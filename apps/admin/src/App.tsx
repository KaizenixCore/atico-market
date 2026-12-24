import React from 'react';
import { BrowserRouter } from 'react-router-dom';
import { AppRoutes } from './routes';
import { APP_BASENAME } from './lib/routes-paths';

export default function App() {
  return (
    <BrowserRouter basename={APP_BASENAME}>
      <AppRoutes />
    </BrowserRouter>
  );
}
