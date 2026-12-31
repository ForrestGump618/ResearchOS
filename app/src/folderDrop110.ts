// WebView file handles are only valid when captured during drop. Keep relative names
// for display, never convert them to local filesystem paths.
export type DroppedFile = File & { relative110?: string };
export async function folderCopies(roots: FileSystemEntry[]) {
  const files: DroppedFile[] = [];
  let bytes = 0,
    visited = 0;
  async function walk(
    entry: FileSystemEntry,
    parent: string,
    depth: number,
  ): Promise<void> {
    if (
      entry.name.startsWith(".") ||
      /[\\/]/.test(entry.name) ||
      /^(thumbs\.db|desktop\.ini)$/i.test(entry.name)
    )
      return;
    if (++visited > 500 || depth > 16)
      throw Error("目录层级或文件过多，请使用“链接文件夹”");
    const path = parent + entry.name;
    if (entry.isDirectory) {
      const reader = (entry as FileSystemDirectoryEntry).createReader();
      while (true) {
        const children = await new Promise<FileSystemEntry[]>(
          (resolve, reject) => reader.readEntries(resolve, reject),
        );
        if (!children.length) break;
        for (const child of children) await walk(child, path + "/", depth + 1);
      }
    } else if (entry.isFile) {
      const file = await new Promise<File>((resolve, reject) =>
        (entry as FileSystemFileEntry).file(resolve, reject),
      );
      bytes += file.size;
      if (
        files.length >= 100 ||
        file.size > 64 * 1024 ** 2 ||
        bytes > 256 * 1024 ** 2
      )
        throw Error("文件较多或过大，请使用“链接文件夹”");
      files.push(Object.assign(file, { relative110: path }));
    }
  }
  for (const entry of roots) await walk(entry, "", 0);
  if (!files.length) throw Error("文件夹内没有可复制的文件");
  return files;
}
