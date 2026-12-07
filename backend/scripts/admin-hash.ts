/**
 * Makes the stored hash for an admin password: `npm run admin:hash`.
 * Asks for the password twice without showing it and prints only the hash,
 * which goes into the admins table. The password itself is never printed or saved.
 */
import { stdin, stdout } from 'node:process';
import { hashPassword } from '../src/modules/admin/admin-password';

const MIN_LENGTH = 12;

function askHidden(question: string): Promise<string> {
  return new Promise((resolve) => {
    // Echo off before the prompt shows, so nothing typed can appear on screen.
    stdin.setRawMode(true);
    stdout.write(question);
    stdin.resume();
    stdin.setEncoding('utf8');
    let value = '';
    const onData = (key: string) => {
      for (const ch of key) {
        if (ch === '\r' || ch === '\n') {
          stdin.setRawMode(false);
          stdin.pause();
          stdin.off('data', onData);
          stdout.write('\n');
          resolve(value);
          return;
        }
        if (ch === '\u0003') process.exit(130); // Ctrl+C
        if (ch === '\u007f')
          value = value.slice(0, -1); // Backspace
        else value += ch;
      }
    };
    stdin.on('data', onData);
  });
}

async function main(): Promise<void> {
  if (!stdin.isTTY) {
    throw new Error(
      'Run this in a terminal: it reads the password from the keyboard.',
    );
  }
  const password = await askHidden('Admin password: ');
  if (password.length < MIN_LENGTH) {
    throw new Error(`Use at least ${MIN_LENGTH} characters.`);
  }
  if ((await askHidden('Again: ')) !== password) {
    throw new Error('The two passwords are different.');
  }
  stdout.write(`${await hashPassword(password)}\n`);
}

main().catch((err: Error) => {
  stdout.write(`${err.message}\n`);
  process.exit(1);
});
