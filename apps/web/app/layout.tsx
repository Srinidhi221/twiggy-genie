import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = { title: 'Genie | Twiggy Genie', description: 'A safe food ordering assistant' };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
