export function shouldUseSecureCookies(request: Request) {
  const forwardedProto = request.headers.get("x-forwarded-proto");

  if (forwardedProto) {
    return forwardedProto.includes("https");
  }

  try {
    return new URL(request.url).protocol === "https:";
  } catch {
    return false;
  }
}
