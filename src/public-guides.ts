declare const OMD_BUILD_GUIDE_SOURCE: string;

// CI pins this to the PR head rather than its temporary merge commit. This also
// makes a new guide usable in a candidate before it exists on the default branch.
const guideSource = typeof OMD_BUILD_GUIDE_SOURCE === "string" ? OMD_BUILD_GUIDE_SOURCE : "main";
if (guideSource !== "main" && !/^[0-9a-f]{40}$/u.test(guideSource)) {
  throw new Error("Invalid public guide source commit.");
}

export function publicGuideUrl(path: "companion-install.md" | "getting-started-mac.en.md"): string {
  return `https://github.com/omd-local/obsidian-omd-home/blob/${guideSource}/docs/${path}`;
}
