import React from 'react';

// One head for all four. Only the eyes and mouth change; no eyebrows.
const HEART =
  'M0 2.5C-1.6 1.2-3 .1-3-1.2c0-1.2 1.5-1.7 3-.4 1.5-1.3 3-.8 3 .4C3 .1 1.6 1.2 0 2.5Z';

const FACES = {
  bad: (
    <>
      <path d="M7.9 11.4 9.7 10.2M16.1 11.4 14.3 10.2" />
      <path d="M8.9 16.4c.9-1.4 1.9-2 3.1-2s2.2.6 3.1 2" />
    </>
  ),
  okay: (
    <>
      <circle cx="8.8" cy="10" r=".9" fill="currentColor" stroke="none" />
      <circle cx="15.2" cy="10" r=".9" fill="currentColor" stroke="none" />
      <path d="M9 15h6" />
    </>
  ),
  good: (
    <>
      <path d="M7.4 10.9c.4-1.7 2.6-1.7 3 0M13.6 10.9c.4-1.7 2.6-1.7 3 0" />
      <path d="M8.9 14.2c.9 1.4 1.9 2 3.1 2s2.2-.6 3.1-2" />
    </>
  ),
  amazing: (
    <>
      <path d={HEART} transform="translate(8.5 9.7) scale(.85)" />
      <path d={HEART} transform="translate(15.5 9.7) scale(.85)" />
      <path d="M9 14.6h6c-.25 1.8-1.35 3-3 3s-2.75-1.2-3-3Z" />
    </>
  ),
};

const Face = ({ answer, className = 'h-8 w-8' }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.75"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    className={className}
  >
    <circle cx="12" cy="12" r="9.15" fill="currentColor" fillOpacity=".14" />
    {FACES[answer]}
  </svg>
);

export default Face;
