/** Turn-scoped inbox. Only model generation can be preempted, never a database commit. */
export class Inbox {
  private queued: string[] = [];
  private wake?: () => void;
  published: string[] = [];
  get waiting() {
    return this.queued.length > 0;
  }
  push(text: string) {
    const s = text.trim();
    if (!s || s.length > 4000 || this.published.length >= 15)
      throw Error("每条补充最多 4000 字，每轮最多 15 条");
    this.queued.push(s);
    this.published.push(s);
    this.wake?.();
  }
  take(protocol: string) {
    if (!this.waiting) return [];
    const text =
      "用户最新补充，优先于之前的要求。请结合已暂存的结果调整后续操作；如旧变更与新要求相冲突，用 workflow_reset 清除暂存并重新执行。\n" +
      this.queued.splice(0).join("\n");
    switch (protocol) {
      case "Gemini":
        return [{ role: "user", parts: [{ text }] }];
      case "Anthropic":
        return [{ role: "user", content: [{ type: "text", text }] }];
      default:
        return [{ role: "user", content: text }];
    }
  }
  async next<T>(promise: Promise<T>, cancel: () => void) {
    const interrupt = new Promise<undefined>((resolve) => {
      this.wake = () => {
        cancel();
        resolve(undefined);
      };
    });
    try {
      return await Promise.race([promise, interrupt]);
    } finally {
      this.wake = undefined;
    }
  }
}
