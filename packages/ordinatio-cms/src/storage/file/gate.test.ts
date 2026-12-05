import { describe, expect, it } from 'vitest';
import { Gate } from './gate';

const tick = (ms = 5) => new Promise(resolve => setTimeout(resolve, ms));

function deferred(): { promise: Promise<void>; resolve: () => void } {
  let resolve!: () => void;
  const promise = new Promise<void>(done => {
    resolve = done;
  });
  return { promise, resolve };
}

describe('the gate between operations on one file storage', () => {
  it('runs exclusive work one at a time, in the order asked', async () => {
    const gate = new Gate(1000);
    const events: string[] = [];
    const work = (name: string, ms: number) => async () => {
      events.push(`${name} start`);
      await tick(ms);
      events.push(`${name} end`);
      return name;
    };
    const results = await Promise.all([gate.exclusive(work('a', 20)), gate.exclusive(work('b', 1)), gate.exclusive(work('c', 1))]);
    expect(results).toEqual(['a', 'b', 'c']);
    expect(events).toEqual(['a start', 'a end', 'b start', 'b end', 'c start', 'c end']);
  });

  it('lets the next one in after a failure', async () => {
    const gate = new Gate(1000);
    await expect(gate.exclusive(async () => Promise.reject(new Error('boom')))).rejects.toThrow('boom');
    await expect(gate.exclusive(async () => 'next')).resolves.toBe('next');
  });

  it('gives up waiting with CMS_367, without disturbing the work in progress or the queue behind it', async () => {
    const gate = new Gate(20);
    const hold = deferred();
    const first = gate.exclusive(async () => {
      await hold.promise;
      return 'first';
    });
    let ranSecond = false;
    const second = gate.exclusive(async () => {
      ranSecond = true;
    });
    await expect(second).rejects.toMatchObject({ code: 'CMS_367', context: { waitedMs: 20 }, description: expect.stringContaining('waited too long') });
    hold.resolve();
    await expect(first).resolves.toBe('first');
    await expect(gate.exclusive(async () => 'third')).resolves.toBe('third');
    expect(ranSecond).toBe(false);
  });

  it('keeps the next in line waiting for the work in progress after someone ahead of it gave up', async () => {
    const gate = new Gate(30);
    const hold = deferred();
    const events: string[] = [];
    const first = gate.exclusive(async () => {
      await hold.promise;
      events.push('first end');
    });
    const impatient = gate.exclusive(async () => {
      events.push('impatient ran');
    });
    await expect(impatient).rejects.toMatchObject({ code: 'CMS_367' });
    const third = gate.exclusive(async () => {
      events.push('third start');
    }).catch(error => events.push(`third ${(error as { code: string }).code}`));
    await tick(10);
    expect(events).toEqual([]);
    hold.resolve();
    await Promise.all([first, third]);
    expect(events).toEqual(['first end', 'third start']);
  });

  it('holds a write until every read under way has finished, not just the first', async () => {
    const gate = new Gate(1000);
    const quick = deferred();
    const slow = deferred();
    const events: string[] = [];
    const reads = [
      gate.read(async () => { await quick.promise; events.push('quick read end'); }),
      gate.read(async () => { await slow.promise; events.push('slow read end'); }),
    ];
    const writing = gate.write(async () => { events.push('write'); });
    quick.resolve();
    await tick();
    expect(events).toEqual(['quick read end']);
    slow.resolve();
    await Promise.all([...reads, writing]);
    expect(events).toEqual(['quick read end', 'slow read end', 'write']);
  });

  it('does not make reads wait for exclusive work, only for files being written', async () => {
    const gate = new Gate(1000);
    const hold = deferred();
    const events: string[] = [];
    const transaction = gate.exclusive(async () => {
      await hold.promise;
      await gate.write(async () => {
        events.push('write start');
        await tick(20);
        events.push('write end');
      });
    });
    await gate.read(async () => events.push('read during transaction'));
    hold.resolve();
    await tick(1);
    await gate.read(async () => events.push('read after write'));
    await transaction;
    expect(events).toEqual(['read during transaction', 'write start', 'write end', 'read after write']);
  });

  it('holds a write until reads already under way have finished', async () => {
    const gate = new Gate(1000);
    const slowRead = deferred();
    const events: string[] = [];
    const reading = gate.read(async () => {
      await slowRead.promise;
      events.push('read end');
    });
    const writing = gate.write(async () => {
      events.push('write');
    });
    await tick();
    expect(events).toEqual([]);
    slowRead.resolve();
    await Promise.all([reading, writing]);
    expect(events).toEqual(['read end', 'write']);
  });

  it('releases waiting reads even when the write fails', async () => {
    const gate = new Gate(1000);
    const failing = gate.write(async () => {
      await tick();
      throw new Error('disk full');
    });
    const read = gate.read(async () => 'ok');
    await expect(failing).rejects.toThrow('disk full');
    await expect(read).resolves.toBe('ok');
  });
});
