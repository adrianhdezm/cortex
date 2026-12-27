import { once } from 'node:events';
import { type ServerResponse, createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { json } from 'node:stream/consumers';

/** What the model does with each request: it answers with a text, says that there is no such model, refuses in other words, or never answers. */
export type ModelBehavior =
  | { readonly type: 'answers'; readonly text: string }
  | { readonly type: 'missing' }
  | { readonly type: 'refuses' }
  | { readonly type: 'hangs' };

/** Answers as Anthropic's Messages API does. */
function answerClaude(res: ServerResponse, model: string, text: string): void {
  const send = (type: string, data: object) => res.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`);
  const usage = { input_tokens: 1, output_tokens: 1 };
  const message = { id: 'msg_1', type: 'message', role: 'assistant', model, content: [], stop_reason: null, usage };
  send('message_start', { message });
  send('content_block_start', { index: 0, content_block: { type: 'text', text: '' } });
  send('content_block_delta', { index: 0, delta: { type: 'text_delta', text } });
  send('content_block_stop', { index: 0 });
  send('message_delta', { delta: { stop_reason: 'end_turn' }, usage });
  send('message_stop', {});
  res.end();
}

/** Answers as OpenAI's Responses API does. */
function answerCodex(res: ServerResponse, text: string): void {
  const send = (type: string, data: object) => res.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`);
  const item = { type: 'message', role: 'assistant', id: 'msg_1', content: [{ type: 'output_text', text }] };
  send('response.created', { response: { id: 'resp_1' } });
  send('response.output_item.done', { item });
  send('response.completed', { response: { id: 'resp_1', usage: { input_tokens: 1, output_tokens: 1, total_tokens: 2 } } });
  res.end();
}

/** Stands in for the models of Claude and Codex, and keeps each request it was sent, as JSON. */
export async function startAnsweringModel(behavior: ModelBehavior) {
  const requests: { readonly model: string; readonly body: string }[] = [];
  const server = createServer((req, res) => {
    void (async () => {
      const isClaude = req.url?.startsWith('/v1/messages') === true;
      if (req.method !== 'POST' || (!isClaude && req.url !== '/v1/responses')) {
        res.writeHead(404).end('{}');
        return;
      }
      const body = await json(req);
      const model = typeof body === 'object' && body !== null && 'model' in body ? String(body.model) : '';
      requests.push({ model, body: JSON.stringify(body) });
      if (behavior.type === 'answers') {
        res.writeHead(200, { 'content-type': 'text/event-stream' });
        if (isClaude) {
          answerClaude(res, model, behavior.text);
        } else {
          answerCodex(res, behavior.text);
        }
      } else if (behavior.type === 'missing') {
        const error = isClaude
          ? { type: 'not_found_error', message: `model: ${model}` }
          : { type: 'invalid_request_error', code: 'model_not_found', message: `The model ${model} does not exist` };
        res.writeHead(404, { 'content-type': 'application/json' }).end(JSON.stringify({ type: 'error', error }));
      } else if (behavior.type === 'refuses') {
        const error = { type: 'invalid_request_error', message: 'not today' };
        res.writeHead(400, { 'content-type': 'application/json' }).end(JSON.stringify({ type: 'error', error }));
      }
    })();
  }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  return {
    url: `http://127.0.0.1:${String((server.address() as AddressInfo).port)}`,
    requests,
    close: () => {
      server.close();
      server.closeAllConnections();
    }
  };
}
