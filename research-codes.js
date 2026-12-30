// Treat codes as opaque text so e.g. 001 and 01 remain distinct.
export const validCode = value => typeof value === 'string' && /^[a-z0-9][a-z0-9_-]{0,31}$/i.test(value)
