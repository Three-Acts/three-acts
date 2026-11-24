import fs from 'node:fs';
import path from 'node:path';

function explicitSuccess(value) {
  return value && typeof value === 'object' && typeof value.success === 'boolean'
    ? value.success
    : null;
}

export function nativeOutcome(result) {
  const explicit = [explicitSuccess(result?.structuredContent)];
  for (const block of result?.content ?? []) {
    if (block.type !== 'text' || typeof block.text !== 'string') continue;
    try { explicit.push(explicitSuccess(JSON.parse(block.text.trim()))); }
    catch { /* Generic text does not establish native success or failure. */ }
  }
  const failed = result?.isError === true || explicit.includes(false);
  const succeeded = !failed && explicit.includes(true);
  return {
    nativeSuccess: failed ? false : succeeded ? true : null,
    nativeFailure: failed ? true : succeeded ? false : null,
  };
}

export function saveProof(payload, destination) {
  fs.mkdirSync(path.dirname(destination), { recursive: true });
  const temporary = `${destination}.${process.pid}.tmp`;
  fs.writeFileSync(temporary, `${JSON.stringify(payload, null, 2)}\n`, { mode: 0o600 });
  fs.renameSync(temporary, destination);
  const result = payload.result ?? payload;
  const images = [];
  const saveImage = (data, mime) => {
    const extension = mime === 'image/jpeg' ? 'jpg' : mime === 'image/webp' ? 'webp' : 'png';
    const file = destination.replace(/\.json$/, '') + `-${images.length}.${extension}`;
    fs.writeFileSync(file, Buffer.from(data, 'base64'), { mode: 0o600 });
    images.push(file);
    return file;
  };
  const preview = [];
  for (const block of result.content ?? []) {
    if (block.type === 'image') saveImage(block.data, block.mimeType);
    else if (block.type === 'text') {
      const text = block.text.replace(/(?:iVBORw0KGgo|\/9j\/|UklGR)[A-Za-z0-9+/=]{100,}/g, data => {
        const mime = data.startsWith('/9j/') ? 'image/jpeg' : data.startsWith('UklGR') ? 'image/webp' : 'image/png';
        return `[native image: ${saveImage(data, mime)}]`;
      });
      preview.push(text.length > 14000 ? `${text.slice(0, 14000)} [preview truncated; full response retained]` : text);
    }
  }
  const outcome = nativeOutcome(result);
  return {
    responseFile: destination,
    isError: result.isError === true || outcome.nativeFailure === true,
    ...outcome,
    images,
    preview,
  };
}
