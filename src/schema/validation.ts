import { z } from 'zod';

// Figma's plugin sandbox does not need runtime-generated validators.
z.config({ jitless: true });

export { z };
