import { createApp } from './app.js';

export const app = createApp();
const port = process.env.PORT || 8080;
const host = process.env.HOST || '0.0.0.0';

if (process.env.NODE_ENV !== 'test') {
  app.listen(Number(port), host, () => {
    console.log(`Kazhudha backend listening at http://${host}:${port}`);
  });
}
