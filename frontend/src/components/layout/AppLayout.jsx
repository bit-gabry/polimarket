import React from 'react';
import { Outlet } from 'react-router-dom';
import { Navbar } from './Navbar';
import { Footer } from './Footer';

export function AppLayout() {
  return (
    <div className="flex flex-col min-h-screen bg-canvas text-ink">
      <Navbar />
      <main className="flex-1 max-w-[1280px] w-full mx-auto px-4 sm:px-7 py-8">
        <Outlet />
      </main>
      <Footer />
    </div>
  );
}
