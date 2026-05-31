export type ArtAssetCategory = "background" | "character" | "title" | "ending";

export type ArtAssetStatus = "planned" | "ready";

export type ArtAsset = {
  id: string;
  name: string;
  category: ArtAssetCategory;
  src: string;
  thumbSrc?: string;
  status: ArtAssetStatus;
  tags?: string[];
  notes?: string;
};

export type ArtLibrary = {
  backgrounds: ArtAsset[];
  characters: ArtAsset[];
  titleScreens: ArtAsset[];
  endingScreens: ArtAsset[];
};

export const ART_ASSET_ROOT = "/art";

export function buildArtAssetUrl(...segments: string[]) {
  return [ART_ASSET_ROOT, ...segments.map((segment) => segment.replace(/^\/+|\/+$/g, ""))]
    .filter(Boolean)
    .join("/");
}

export const artLibrary: ArtLibrary = {
  backgrounds: [
    {
      id: "bg_classroom_interior",
      name: "深海教室主背景",
      category: "background",
      src: buildArtAssetUrl("backgrounds", "background.png"),
      status: "ready",
      tags: ["主场景", "教室", "深海"],
      notes: "当前主场景已接入的深海教室背景图。",
    },
  ],
  characters: [
    {
      id: "char_laoma_default",
      name: "马建国默认立绘",
      category: "character",
      src: buildArtAssetUrl("characters", "extracted", "char_laoma_large.png"),
      thumbSrc: buildArtAssetUrl("characters", "extracted", "char_laoma_small.png"),
      status: "ready",
      tags: ["角色", "马建国", "默认"],
    },
    {
      id: "char_liuli_default",
      name: "刘美丽默认立绘",
      category: "character",
      src: buildArtAssetUrl("characters", "extracted", "char_meili_large.png"),
      thumbSrc: buildArtAssetUrl("characters", "extracted", "char_meili_small.png"),
      status: "ready",
      tags: ["角色", "刘美丽", "默认"],
    },
    {
      id: "char_wangtz_default",
      name: "王铁柱默认立绘",
      category: "character",
      src: buildArtAssetUrl("characters", "extracted", "char_tiezhu.png"),
      thumbSrc: buildArtAssetUrl("characters", "extracted", "char_tiezhu.png"),
      status: "ready",
      tags: ["角色", "王铁柱", "默认"],
    },
    {
      id: "char_zhaoxy_default",
      name: "赵小鱼默认立绘",
      category: "character",
      src: buildArtAssetUrl("characters", "extracted", "char_xiaoyu.png"),
      thumbSrc: buildArtAssetUrl("characters", "extracted", "char_xiaoyu.png"),
      status: "ready",
      tags: ["角色", "赵小鱼", "默认"],
    },
  ],
  titleScreens: [
    {
      id: "title_main",
      name: "标题页主视觉",
      category: "title",
      src: buildArtAssetUrl("title", "title.png"),
      status: "ready",
      tags: ["封面", "标题页", "主视觉"],
      notes: "标题页主视觉已接入 title.png。",
    },
  ],
  endingScreens: [
    {
      id: "ending_vacation",
      name: "结局页-终于放假",
      category: "ending",
      src: buildArtAssetUrl("endings", "ending.png"),
      status: "ready",
      tags: ["结局", "放假"],
      notes: "当前所有结局统一使用 ending.png 作为结局背景。",
    },
    {
      id: "ending_cancel_exam",
      name: "结局页-高考取消",
      category: "ending",
      src: buildArtAssetUrl("endings", "ending.png"),
      status: "ready",
      tags: ["结局", "高考取消"],
      notes: "当前所有结局统一使用 ending.png 作为结局背景。",
    },
    {
      id: "ending_pet_takeover",
      name: "结局页-宠物占领学校",
      category: "ending",
      src: buildArtAssetUrl("endings", "ending.png"),
      status: "ready",
      tags: ["结局", "宠物"],
      notes: "当前所有结局统一使用 ending.png 作为结局背景。",
    },
    {
      id: "ending_all_dead",
      name: "结局页-全员死亡",
      category: "ending",
      src: buildArtAssetUrl("endings", "ending.png"),
      status: "ready",
      tags: ["结局", "全员死亡"],
      notes: "当前所有结局统一使用 ending.png 作为结局背景。",
    },
  ],
};

export function getAllArtAssets() {
  return [
    ...artLibrary.backgrounds,
    ...artLibrary.characters,
    ...artLibrary.titleScreens,
    ...artLibrary.endingScreens,
  ];
}

export function getArtAssetsByCategory(category: ArtAssetCategory) {
  if (category === "background") return artLibrary.backgrounds;
  if (category === "character") return artLibrary.characters;
  if (category === "title") return artLibrary.titleScreens;
  return artLibrary.endingScreens;
}

export function getAssetById(id: string) {
  return getAllArtAssets().find((asset) => asset.id === id);
}

export function getAssetUrl(id: string) {
  return getAssetById(id)?.src;
}

export const artLibraryTemplate = {
  backgrounds: [
    {
      id: "bg_campus_exterior_day",
      name: "校舍外景-白天",
      category: "background",
      src: buildArtAssetUrl("backgrounds", "bg-campus-exterior-day.webp"),
      status: "planned",
      tags: ["主场景", "校舍", "白天"],
      notes: "用于主界面、日常事件、开局氛围图。",
    },
  ],
  characters: [
    {
      id: "char_laoma_default",
      name: "马建国-默认立绘",
      category: "character",
      src: buildArtAssetUrl("characters", "char-laoma-default.webp"),
      thumbSrc: buildArtAssetUrl("characters", "thumbs", "char-laoma-default.webp"),
      status: "planned",
      tags: ["马建国", "老师", "默认"],
      notes: "建议角色立绘与缩略图成对提供。",
    },
  ],
  titleScreens: [
    {
      id: "title_main",
      name: "标题页主视觉",
      category: "title",
      src: buildArtAssetUrl("title", "title-main.webp"),
      status: "planned",
      tags: ["标题页", "主视觉"],
      notes: "用于开始菜单或开场封面。",
    },
  ],
  endingScreens: [
    {
      id: "ending_vacation",
      name: "结局-放假线",
      category: "ending",
      src: buildArtAssetUrl("endings", "ending-vacation.webp"),
      status: "planned",
      tags: ["结局", "放假"],
      notes: "建议和结局 key 保持同名，方便程序映射。",
    },
  ],
} satisfies ArtLibrary;
