import type {Metadata} from 'next';
import './globals.css'; // Global styles

export const metadata: Metadata = {
  title: 'Remotion Studio',
  description: 'Remotion Studio workspace (my-video) with consolidated Remotion, Three.js, and motion skills in .gemini.',
  openGraph: {
    title: 'Remotion Studio',
    description: 'Remotion Studio workspace (my-video) with consolidated Remotion, Three.js, and motion skills in .gemini.',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Remotion Studio',
    description: 'Remotion Studio workspace (my-video) with consolidated Remotion, Three.js, and motion skills in .gemini.',
  },
};

export default function RootLayout({children}: {children: React.ReactNode}) {
  return (
    <html lang="en">
      <body suppressHydrationWarning>{children}</body>
    </html>
  );
}
