export type Statut = 'developpement' | 'production' | 'deprecie';

export const STATUTS: Statut[] = ['production', 'developpement', 'deprecie'];

export const LIBELLES_STATUT: Record<Statut, string> = {
    production: 'En production',
    developpement: 'En développement',
    deprecie: 'Déprécié',
};

export type Service = {
    id: string;
    nom: string;
    equipe: string;
    statut: Statut;
    description?: string;
    revision?: number;
    versionCourante?: string;
    dernierDeploiementLe?: string;
    creeLe: string;
};

export type Deploiement = {
    id: string;
    version: string;
    deployePar: string;
    deployeLe: string;
    statutDeploiement?: 'EN_COURS' | 'SUCCES' | 'ECHEC';
};