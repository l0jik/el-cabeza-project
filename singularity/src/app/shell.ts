/** What the page can ask of whatever it runs in: the Android app (android/), a claude.ai page, or neither. */
interface AndroidShell { keepScreenOn(on: boolean): void; save(name: string, text: string): void }
interface PageHost { use?(name: string): Promise<{ save(f: { filename: string; data: string }): Promise<unknown> } | null> }

const around = window as { CabezaApp?: AndroidShell; claude?: PageHost };
export const androidShell: AndroidShell | undefined = around.CabezaApp;

/** Offers a text as a file to keep. In both hosts a plain download is refused, so they do it themselves. */
export async function saveFile(name: string, text: string): Promise<void> {
  if (androidShell) { androidShell.save(name, text); return; }
  if (around.claude?.use) { await (await around.claude.use('downloads'))?.save({ filename: name, data: text }).catch(() => {}); return; }
  const a = document.createElement('a'), url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
