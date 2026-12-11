import { lireConfig } from './config.ts';
import { demarrer } from './demarrer.ts';

const app = await demarrer(lireConfig(process.env));

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
    process.once(signal, () => void app.close());
}
