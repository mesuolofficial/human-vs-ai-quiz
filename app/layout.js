import './globals.css';
import { Poppins } from 'next/font/google';
import Header from '@/components/Header';

const font = Poppins({ subsets: ['latin'], weight: ['400', '500', '600', '700'] });

export const metadata = {
  title: 'Human vs AI',
  description: 'Human vs AI quiz - Afghan Initiative Society, University of Lahore',
};
export const viewport = { width: 'device-width', initialScale: 1 };

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body className={font.className}>
        <Header />
        <main className="wrap">{children}</main>
      </body>
    </html>
  );
}
