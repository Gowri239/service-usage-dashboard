import express from 'express';
import { loadUsage } from './data/loadUsage.js';
import { createUsageRouter } from './routes/usage.js';

const app = express();
const port = Number(process.env.PORT ?? 3001);
const records = loadUsage();

app.get('/api/health', (_request, response) => response.json({ status: 'ok' }));
app.use('/api/usage', createUsageRouter(records));
app.listen(port, () => console.info(`Usage API listening on http://localhost:${port}`));
