import sharp from 'sharp';

let fixture;
export async function licenseFiles() {
  fixture ||= Promise.all([
    sharp({ create: { width: 600, height: 400, channels: 3, background: '#246ca0' } }).jpeg().toBuffer(),
    sharp({ create: { width: 600, height: 400, channels: 3, background: '#d9a428' } }).png().toBuffer(),
  ]);
  const [front, back] = await fixture;
  return {
    licenseFront: { buffer: front, size: front.length, mimetype: 'image/jpeg', originalname: 'front-test.jpg' },
    licenseBack: { buffer: back, size: back.length, mimetype: 'image/png', originalname: 'back-test.png' },
  };
}
