import { executer } from './commande.ts';
import { lireConfig } from './config.ts';

try {
    console.log(await executer(process.argv.slice(2), lireConfig(process.env)));
} catch (erreur) {
    console.error(erreur instanceof Error ? erreur.message : erreur);
    process.exitCode = 1;
}
