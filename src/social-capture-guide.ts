// Ship both guides with this change; keep help independent of historical commit IDs.
const SOCIAL_CAPTURE_GUIDE_ROOT = "https://github.com/omd-local/obsidian-omd-home/blob/main/docs/";

export function renderSocialCaptureGuideLinks(container: HTMLElement, cls = ""): void {
  const help = container.createEl("p", { cls });
  help.createEl("a", {
    text: "Cookie setup guide (English)",
    cls: "external-link",
    attr: {
      href: `${SOCIAL_CAPTURE_GUIDE_ROOT}social-capture-cookies.md`,
      target: "_blank",
      rel: "noopener noreferrer",
    },
  });
  help.createSpan({ text: " · " });
  help.createEl("a", {
    text: "Cookie 设置步骤（中文）",
    cls: "external-link",
    attr: {
      href: `${SOCIAL_CAPTURE_GUIDE_ROOT}social-capture-cookies.zh-CN.md`,
      target: "_blank",
      rel: "noopener noreferrer",
    },
  });
}
