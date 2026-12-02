import { runCli } from '../src/lib/adventures/nodeLoader';

process.exitCode = runCli(process.argv.slice(2), {
  out: (l) => console.log(l),
  err: (l) => console.error(l),
});
