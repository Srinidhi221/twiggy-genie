import path from 'node:path';
import { config } from 'dotenv';
import { createApp } from './app.js';

config({ path: path.resolve(process.cwd(), '../../.env') });

const port = Number(process.env.PORT ?? 3000);
const app = createApp();
app.listen(port, () => console.log(`Twiggy Genie API listening on http://localhost:${port}`));
