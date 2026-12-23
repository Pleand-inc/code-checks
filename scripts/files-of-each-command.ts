const BYTES_OF_THE_FILES_OF_ONE_COMMAND = 100_000;

export function filesOfEachCommand(files: string[]) {
  const commands = new Array<string[]>();
  let bytes = 0;
  for (const file of files) {
    const bytesOfTheFile = Buffer.byteLength(`${file}\0`);
    const last = commands.at(-1);
    bytes += bytesOfTheFile;
    if (last === undefined || bytes > BYTES_OF_THE_FILES_OF_ONE_COMMAND) {
      commands.push([file]);
      bytes = bytesOfTheFile;
    } else {
      last.push(file);
    }
  }
  return commands;
}
