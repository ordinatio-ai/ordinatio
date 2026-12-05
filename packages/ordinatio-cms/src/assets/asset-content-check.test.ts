import { describe, expect, it } from 'vitest';
import { contentProblem } from './asset-content-check';

const head = (...bytes: number[]) => Uint8Array.from([...bytes, ...new Array(16).fill(0)].slice(0, 16));
const text = (value: string) => async () => value;

describe('contentProblem', () => {
  it.each([
    ['image/png', head(0x89, 0x50, 0x4e, 0x47)],
    ['image/jpeg', head(0xff, 0xd8, 0xff)],
    ['image/gif', Uint8Array.from([...'GIF89a'].map(c => c.charCodeAt(0)))],
    ['video/webm', head(0x1a, 0x45, 0xdf, 0xa3)],
  ])('accepts a %s that starts like one', (type, bytes) => {
    expect(contentProblem(type, bytes)).toBeNull();
  });

  it('accepts an MP4 and a WebP by their own markers', () => {
    const mp4 = Uint8Array.from([0, 0, 0, 0x18, ...[...'ftyp'].map(c => c.charCodeAt(0)), 0, 0, 0, 0, 0, 0, 0, 0]);
    const webp = Uint8Array.from([...[...'RIFF'].map(c => c.charCodeAt(0)), 0, 0, 0, 0, ...[...'WEBP'].map(c => c.charCodeAt(0))]);

    expect(contentProblem('video/mp4', mp4)).toBeNull();
    expect(contentProblem('image/webp', webp)).toBeNull();
  });

  it.each(['image/png', 'image/jpeg', 'image/gif', 'image/webp', 'video/mp4', 'video/webm', 'text/html'])('refuses text claiming to be %s', (type) => {
    expect(contentProblem(type, new TextEncoder().encode('<html>hello there</html>').slice(0, 16))).toEqual(expect.any(String));
  });

  it('accepts a plain SVG, with or without an XML declaration, and refuses active content', async () => {
    const plain = '<svg xmlns="http://www.w3.org/2000/svg"><rect/></svg>';
    const declared = '﻿<?xml version="1.0"?>\n<!-- made by hand -->\n<svg><rect/></svg>';

    expect(await contentProblem('image/svg+xml', head(), text(plain))).toBeNull();
    expect(await contentProblem('image/svg+xml', head(), text(declared))).toBeNull();
    const exported = '<?xml version="1.0"?><!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN" "http://www.w3.org/Graphics/SVG/1.1/DTD/svg11.dtd"><svg><rect/></svg>';
    expect(await contentProblem('image/svg+xml', head(), text(exported))).toBeNull();
    for (const bad of ['<svg><script>1</script></svg>', '<svg onload="x()"></svg>', '<svg><a href="javascript:x"/></svg>', '<!DOCTYPE svg [<!ENTITY x "y">]><svg/>', '<html></html>',
      '<svg xmlns:s="http://www.w3.org/2000/svg"><s:script>alert(1)</s:script></svg>',
      '<svg xmlns:s="http://www.w3.org/2000/svg"><s:foreignObject/></svg>',
      '<svg><a href="jav&#97;script:alert(1)"/></svg>',
      '<svg><a href="&#x6A;avascript:alert(1)"/></svg>',
      '<svg><a href="java&#9;script:alert(1)"/></svg>',
      '<svg><a href="javascript&colon;alert(1)"/></svg>',
      '<svg xmlns:é="http://www.w3.org/2000/svg"><é:script>alert(1)</é:script></svg>',
      '<svg><use href="data:image/svg+xml,x"/></svg>',
      '<html></html>']) {
      expect(await contentProblem('image/svg+xml', head(), text(bad)), bad).toEqual(expect.any(String));
    }
  });
});
