import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Bầu Pizza | Auto Content Studio',
  description: 'Quản lý nội dung và thư viện ảnh Bầu Pizza Quỳnh Lưu',
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="vi"><body>{children}</body></html>;
}
