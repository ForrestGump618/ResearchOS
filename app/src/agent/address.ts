import { previewEndpoint } from "../assistant/rules";
export function modelAddress(raw: string, protocol: string) {
  const value = raw.trim();
  if (!value) throw Error("请填写服务地址");
  if (!previewEndpoint(value, protocol))
    throw Error("请检查服务地址。远程服务请用 HTTPS，密钥请单独填写");
  return value;
}
export const deepSeek = {
  protocol: "Chat",
  endpoint: "https://api.deepseek.com/chat/completions",
  model: "deepseek-flash",
};
export function needsDeepSeekSetup(address: string, protocol: string) {
  try {
    const url = new URL(address);
    if (url.origin !== "https://api.deepseek.com" || url.username || url.password || url.search || url.hash)
      return false;
    const path = url.pathname.replace(/\/+$/, "");
    if (["", "/v1", "/responses", "/v1/responses", "/models", "/v1/models"].includes(path))
      return true;
    return protocol !== "Chat" && ["/chat/completions", "/v1/chat/completions"].includes(path);
  } catch {
    return false;
  }
}
export function diagnose(e: unknown) {
  const message = String(e).replace(/^Error:\s*/, "");
  const code = message.match(/HTTP\s+(\d+)/)?.[1];
  if (!code) return message;
  return (
    "HTTP " +
    code +
    " · " +
    ((
      {
        401: "检查密钥是否有效，粘贴密钥时无需 Bearer 前缀",
        402: "请检查账户余额",
        403: "该密钥没有访问此模型的权限",
        404: "核对协议、接口路径和模型名。若仅模型列表不可用，请手填模型",
        405: "服务不支持此路径，请核对接口类型",
        429: "请求频率或额度受限，请稍后再试",
      } as Record<string, string>
    )[code] || "服务未完成请求，请检查模型与服务状态")
  );
}
