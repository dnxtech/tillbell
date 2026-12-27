export function browserSpeaker(
  synth: Pick<SpeechSynthesis, "speak"> | undefined = globalThis.speechSynthesis,
  Utterance: new (text: string) => SpeechSynthesisUtterance = globalThis.SpeechSynthesisUtterance,
): (text: string) => void {
  return (text) => synth?.speak(new Utterance(text));
}

/** The browser drops a wake lock when the page is hidden, so ask again when it returns. */
export async function keepAwake(nav: Navigator = navigator, doc: Document = document): Promise<() => void> {
  let lock: WakeLockSentinel | undefined;
  const acquire = async () => {
    if (doc.visibilityState !== "visible") return;
    lock = await nav.wakeLock?.request("screen").catch(() => undefined);
  };
  const onVisible = () => void acquire();
  doc.addEventListener("visibilitychange", onVisible);
  await acquire();
  return () => {
    doc.removeEventListener("visibilitychange", onVisible);
    void lock?.release();
  };
}
