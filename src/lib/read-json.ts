/** Thrown when a request body is larger than the limit. */
export class BodyTooLargeError extends Error {}

/** Parses a JSON body of at most `max` bytes. Stops reading as soon as it is longer, whatever Content-Length says. */
export async function readJson(request: Request, max: number): Promise<unknown> {
  if (Number(request.headers.get('Content-Length') ?? 0) > max) throw new BodyTooLargeError();
  if (!request.body) return JSON.parse('');
  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let size = 0;
  let text = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return JSON.parse(text + decoder.decode());
    size += value.byteLength;
    if (size > max) {
      await reader.cancel();
      throw new BodyTooLargeError();
    }
    text += decoder.decode(value, { stream: true });
  }
}
