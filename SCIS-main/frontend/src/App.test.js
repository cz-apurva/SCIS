import React, { act } from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

jest.mock('axios', () => ({
  __esModule: true,
  default: {
    defaults: { headers: { common: {} } },
    get: jest.fn(() => Promise.resolve({ data: [] })),
    post: jest.fn(() => Promise.resolve({ data: {} })),
    put: jest.fn(() => Promise.resolve({ data: {} })),
    delete: jest.fn(() => Promise.resolve({ data: {} })),
  },
}));

jest.mock('leaflet', () => {
  function Icon() {}
  Icon.Default = { prototype: {}, mergeOptions: jest.fn() };
  return {
    __esModule: true,
    default: {
      Icon,
      divIcon: jest.fn(() => ({})),
    },
    Icon,
    divIcon: jest.fn(() => ({})),
  };
});

jest.mock('leaflet/dist/leaflet.css', () => ({}));
jest.mock('react-leaflet', () => ({
  MapContainer: ({ children }) => <div>{children}</div>,
  TileLayer: () => null,
  Marker: () => null,
  Popup: () => null,
  useMapEvents: () => null,
}));

test('renders SCIS landing portal without crashing', async () => {
  const container = document.createElement('div');
  document.body.appendChild(container);
  let root;

  await act(async () => {
    root = ReactDOM.createRoot(container);
    root.render(<App />);
  });

  expect(container.textContent).toMatch(/SCIS/i);

  await act(async () => {
    root.unmount();
  });
  container.remove();
});
