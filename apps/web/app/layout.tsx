import type { Metadata } from 'next';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { auth0 } from '../lib/auth0';
import { estAdmin } from '../lib/droits';
import './globals.css';

export const metadata: Metadata = {
  title: 'DevHub',
  description: 'Console développeur : le catalogue des services',
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  const session = await auth0.getSession();
  const admin = session ? await estAdmin() : false;

  return (
    <html lang="fr">
      <body className="min-h-screen bg-slate-50 text-slate-900 antialiased">
        <header className="border-b border-slate-200 bg-white">
          <div className="mx-auto flex max-w-5xl items-center justify-between px-6 py-4">
            <Link href="/" className="text-lg font-semibold tracking-tight">
              DevHub
            </Link>
            {/* Les routes /auth/* doivent être de vrais liens <a> (pas <Link>) : ce sont des redirections serveur */}
            {session ? (
              <div className="flex items-center gap-4 text-sm">
                <Link href="/services" className="font-medium hover:underline">
                  Catalogue
                </Link>
                {/* Niveau 1 : confort uniquement, la page et l'API revérifient */}
                {admin && (
                  <Link href="/admin" className="font-medium hover:underline">
                    Administration
                  </Link>
                )}
                <span className="text-slate-600">{session.user.name ?? session.user.email}</span>
                <a href="/auth/logout" className="rounded-md border border-slate-300 px-3 py-1.5 hover:bg-slate-100">
                  Se déconnecter
                </a>
              </div>
            ) : (
              <a href="/auth/login" className="rounded-md bg-slate-900 px-3 py-1.5 text-sm text-white hover:bg-slate-700">
                Se connecter
              </a>
            )}
          </div>
        </header>
        <main className="mx-auto max-w-5xl px-6 py-10">{children}</main>
      </body>
    </html>
  );
}
