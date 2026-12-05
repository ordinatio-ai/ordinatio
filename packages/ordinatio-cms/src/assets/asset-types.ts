// The kinds of file the asset library accepts. Pure data, so the browser's
// file picker and the server's check read the same lists.
//
// no-test-ok — constants only.

export const ALLOWED_IMAGE_TYPES: string[] = ['image/jpeg', 'image/png', 'image/webp', 'image/svg+xml', 'image/gif'];

// mp4 (H.264) plays in every browser and webm adds an open codec. quicktime
// is here because iPhones record .mov, the commonest source of a background
// video, and refusing it would block most real uploads.
export const ALLOWED_VIDEO_TYPES: string[] = ['video/mp4', 'video/webm', 'video/quicktime'];

export const ALLOWED_ASSET_TYPES: string[] = [...ALLOWED_IMAGE_TYPES, ...ALLOWED_VIDEO_TYPES];

/** The file picker's `accept` attribute, built from the same list the server checks. */
export const ASSET_ACCEPT_ATTRIBUTE = ALLOWED_ASSET_TYPES.join(',');
