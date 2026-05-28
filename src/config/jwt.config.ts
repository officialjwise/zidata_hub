import { registerAs } from '@nestjs/config';
import * as fs from 'fs';
import * as path from 'path';

export default registerAs('jwt', () => {
  // Read RSA keys from files
  const privateKeyPath =
    process.env['JWT_PRIVATE_KEY_PATH'] ?? './keys/private.pem';
  const publicKeyPath =
    process.env['JWT_PUBLIC_KEY_PATH'] ?? './keys/public.pem';

  let privateKey: string | Buffer;
  let publicKey: string | Buffer;

  try {
    // Resolve paths relative to project root
    const resolvedPrivatePath = path.resolve(process.cwd(), privateKeyPath);
    const resolvedPublicPath = path.resolve(process.cwd(), publicKeyPath);

    privateKey = fs.readFileSync(resolvedPrivatePath, 'utf8');
    publicKey = fs.readFileSync(resolvedPublicPath, 'utf8');
  } catch (error) {
    console.error(
      `Failed to read JWT RSA keys from ${privateKeyPath} and ${publicKeyPath}. ` +
        `Ensure they exist and are readable. Error: ${(error as Error).message}`,
    );
    throw error;
  }

  return {
    privateKey,
    publicKey,
    accessTokenExpiresIn: process.env['JWT_ACCESS_EXPIRES_IN'] ?? '1h',
    refreshTokenExpiresIn: process.env['JWT_REFRESH_EXPIRES_IN'] ?? '7d',
  };
});
