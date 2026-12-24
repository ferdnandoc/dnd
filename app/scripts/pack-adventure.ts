import { runPackCli } from '../src/lib/adventures/packCli';

process.exitCode = runPackCli(process.argv.slice(2), {
  out: (l) => console.log(l),
  err: (l) => console.error(l),
});
