'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useTransition } from 'react';

type Props = {
    error: Error & { digest?: string };
    reset: () => void;
};

export default function ErreurCatalogue({ error, reset }: Props) {
    const router = useRouter();
    const [enCours, demarrerTransition] = useTransition();

    useEffect(() => {
        // En production, on enverrait l'erreur à un outil de suivi (Sentry, CloudWatch RUM…)
        console.error(error);
    }, [error]);

    function reessayer() {
        demarrerTransition(() => {
            router.refresh(); // redemande le rendu au serveur…
            reset(); // …puis réaffiche le segment
        });
    }

    return (
        <div role="alert" className="space-y-4 rounded-lg border border-red-200 bg-red-50 p-6">
            <h2 className="text-lg font-semibold text-red-800">Le catalogue est momentanément indisponible</h2>
            <p className="text-sm text-red-700">L’API n’a pas répondu correctement. Réessaie dans quelques instants.</p>
            {error.digest && <p className="font-mono text-xs text-red-600">Référence : {error.digest}</p>}
            <button
                type="button"
                onClick={reessayer}
                disabled={enCours}
                className="rounded-md bg-red-700 px-4 py-2 text-sm text-white hover:bg-red-800 disabled:opacity-50"
            >
                {enCours ? 'Nouvel essai…' : 'Réessayer'}
            </button>
        </div>
    );
}