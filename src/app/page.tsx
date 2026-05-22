"use client";

import { Canvas, useFrame } from "@react-three/fiber";
import { OrbitControls, Sphere, Torus, Icosahedron, MeshTransmissionMaterial, Text } from "@react-three/drei";
import { EffectComposer, Bloom, ChromaticAberration } from "@react-three/postprocessing";
import { Suspense, useRef, useState, useEffect, useMemo } from "react";
import * as THREE from "three";
import gsap from "gsap";
import { motion, AnimatePresence } from "framer-motion";

// 全局游戏状态，脱离 React 生命周期用于存储自主进化的数值（避免频繁 setState 导致卡顿）
export const gameState = {
  consumedDebris: 0,
  absorbedRadiation: 0,
  flashIntensity: 0,
  latestDescription: "",
  timeScale: 1.0
};

// 宇宙纪元枚举
export type CosmicEpoch = "singularity" | "soup" | "first_stars" | "galactic" | "pale_blue_dot";

export const getCosmicEpoch = (progress: number): CosmicEpoch => {
  if (progress < 5) return "singularity";
  if (progress < 25) return "soup";
  if (progress < 50) return "first_stars";
  if (progress < 90) return "galactic";
  return "pale_blue_dot";
};

export const getCosmicTimeStr = (progress: number): string => {
  if (progress < 5) {
    const s = (progress / 5);
    return `${(s * 1).toFixed(2)} 秒`;
  } else if (progress < 25) {
    const p = (progress - 5) / 20;
    return `${Math.floor(p * 380000)} 年`;
  } else if (progress < 50) {
    const p = (progress - 25) / 25;
    return `${(0.00038 + p * 9.99962).toFixed(4)} 亿年`;
  } else if (progress < 90) {
    const p = (progress - 50) / 40;
    return `${(10.0 + p * 120.0).toFixed(2)} 亿年`;
  } else {
    const p = (progress - 90) / 10;
    return `${(130.0 + p * 8.0).toFixed(2)} 亿年`;
  }
};

export const epochTextMap = {
  singularity: "奇点阶段 (The Singularity)",
  soup: "粒子海洋阶段 (Primordial Soup)",
  first_stars: "恒星诞生阶段 (The First Stars)",
  galactic: "星系演化阶段 (Galactic Evolution)",
  pale_blue_dot: "蓝色行星阶段 (The Pale Blue Dot)"
};

// ==========================
// 宇宙纪元视觉预设 —— 每个纪元拥有截然不同的色彩与形态
// ==========================
const EPOCH_PRESETS: Record<CosmicEpoch, {
  color: string;
  bgColors: [string, string];
  scale: number;
  shaderParameter: { frequency: number; amplitude: number; distortion: number; edgeGlow: number };
  nodeFormation: string;
  appendages: string[];
  envState: "normal" | "snow" | "implosion";
}> = {
  singularity: {
    color: "#ffffff",
    bgColors: ["#000000", "#0a0a0a"],
    scale: 0.4,
    shaderParameter: { frequency: 3.0, amplitude: 0.4, distortion: 3.0, edgeGlow: 5.0 },
    nodeFormation: "quantum",
    appendages: [],
    envState: "implosion"
  },
  soup: {
    color: "#ff6a00",
    bgColors: ["#1a0500", "#331100"],
    scale: 0.8,
    shaderParameter: { frequency: 2.5, amplitude: 0.3, distortion: 2.0, edgeGlow: 3.0 },
    nodeFormation: "quantum",
    appendages: [],
    envState: "snow"
  },
  first_stars: {
    color: "#ffcc00",
    bgColors: ["#0a0800", "#1a1400"],
    scale: 1.3,
    shaderParameter: { frequency: 1.8, amplitude: 0.15, distortion: 1.0, edgeGlow: 3.5 },
    nodeFormation: "double_helix",
    appendages: ["core", "satellites"],
    envState: "normal"
  },
  galactic: {
    color: "#8844ff",
    bgColors: ["#050010", "#0a0020"],
    scale: 1.8,
    shaderParameter: { frequency: 1.2, amplitude: 0.1, distortion: 0.6, edgeGlow: 2.5 },
    nodeFormation: "spiral",
    appendages: ["rings", "shell"],
    envState: "normal"
  },
  pale_blue_dot: {
    color: "#4b8cd1",
    bgColors: ["#000a14", "#001428"],
    scale: 1.2,
    shaderParameter: { frequency: 1.0, amplitude: 0.02, distortion: 0.1, edgeGlow: 1.5 },
    nodeFormation: "sphere",
    appendages: ["core", "tentacles"],
    envState: "normal"
  }
};

// ==========================
// 地图演化时代数据 —— 以中国朝代为主线，从夏朝到现代
// ==========================
export type MapEraId = "xia" | "shang" | "zhou" | "qin" | "han" | "sui_tang" | "song" | "yuan" | "ming" | "qing" | "modern" | "contemporary";

export interface Territory {
  name: string;
  color: string;
  polygon: [number, number][]; // [lat, lng] 坐标点数组，构成多边形
}

export interface MapEra {
  id: MapEraId;
  year: number;
  name: string;
  dynasty: string; // 朝代名
  color: string;
  bgColors: [string, string];
  chinaTerritory: Territory; // 中国版图
  events: string[]; // 本时期重大历史事件（3-5条）
  emperors: string[]; // 在位皇帝/统治者列表
  contemporary: { name: string; detail: string; lat: number; lng: number }[]; // 同时期其他文明
}

export const MAP_ERAS: MapEra[] = [
  {
    id: "xia",
    year: -2070,
    name: "夏朝",
    dynasty: "夏",
    color: "#8B6914",
    bgColors: ["#0a0600", "#1a1000"],
    chinaTerritory: {
      name: "夏朝",
      color: "#8B6914",
      polygon: [
        [37, 107], [36, 110], [35, 112], [34, 114], [33, 115],
        [32, 114], [31, 112], [32, 109], [33, 107], [35, 106], [37, 107]
      ]
    },
    events: [
      "大禹治水成功，因功受舜禅让，建立夏朝，定都阳城（今河南登封）",
      "世袭制取代禅让制，启继承禹位，开启'家天下'时代",
      "太康失国，后羿代夏，少康中兴恢复夏室",
      "二里头文化兴起，中国最早的宫殿建筑群出现，青铜器开始铸造",
      "夏桀暴政，酒池肉林，民不聊生，诸侯叛离",
      "鸣条之战，商汤灭夏，夏朝灭亡（约前1600年）"
    ],
    emperors: [
      "禹（开国）→ 启 → 太康 → 仲康 → 相 → 少康（中兴）→ 杼 → 槐 → 芒 → 泄",
      "不降 → 扃 → 廑 → 孔甲 → 皋 → 发 → 履癸（桀，亡国）"
    ],
    contemporary: [
      { name: "古埃及古王国", detail: "金字塔建造时期，胡夫大金字塔建成，法老权力鼎盛", lat: 29, lng: 31 },
      { name: "苏美尔城邦", detail: "楔形文字成熟，乌尔第三王朝建立，最早法律雏形", lat: 31, lng: 46 },
      { name: "印度河流域", detail: "哈拉帕文明繁荣，城市规划先进，排水系统完善", lat: 29, lng: 72 }
    ]
  },
  {
    id: "shang",
    year: -1600,
    name: "商朝",
    dynasty: "商",
    color: "#B8860B",
    bgColors: ["#0f0800", "#1f1200"],
    chinaTerritory: {
      name: "商朝",
      color: "#B8860B",
      polygon: [
        [38, 108], [37, 112], [36, 115], [35, 117], [34, 119],
        [33, 120], [31, 118], [30, 115], [30, 112], [31, 109],
        [32, 107], [34, 106], [36, 107], [38, 108]
      ]
    },
    events: [
      "甲骨文出现，中国最早的成熟文字体系，用于占卜记录",
      "青铜器铸造达到巅峰，司母戊鼎（重832公斤）问世",
      "盘庚迁殷（今河南安阳），商朝中兴，后世称'殷商'",
      "武丁中兴，妇好率军征伐四方，中国最早有记载的女将军",
      "商纣王帝辛才华横溢却荒淫无度，酒池肉林，炮烙之刑",
      "牧野之战（约前1046年），周武王联合八百诸侯伐纣，商朝灭亡"
    ],
    emperors: [
      "汤（开国）→ 外丙 → 仲壬 → 太甲 → 沃丁 → 太庚 → 小甲 → 雍己 → 太戊",
      "中丁 → 外壬 → 河亶甲 → 祖乙 → 祖辛 → 沃甲 → 祖丁 → 南庚 → 阳甲",
      "盘庚（迁殷）→ 小辛 → 小乙 → 武丁（中兴）→ 祖庚 → 祖甲 → 廪辛 → 康丁",
      "武乙 → 文丁 → 帝乙 → 帝辛（纣，亡国）"
    ],
    contemporary: [
      { name: "古埃及新王国", detail: "图特摩斯三世扩张，卡迭石战役，图坦卡蒙墓葬", lat: 26, lng: 32 },
      { name: "迈锡尼文明", detail: "特洛伊战争时期，希腊青铜文明鼎盛，线形文字B", lat: 37, lng: 22 },
      { name: "赫梯帝国", detail: "小亚细亚强国，最早使用铁器，与埃及争霸", lat: 39, lng: 34 }
    ]
  },
  {
    id: "zhou",
    year: -1046,
    name: "西周 / 东周",
    dynasty: "周",
    color: "#CD853F",
    bgColors: ["#0a0800", "#1a1500"],
    chinaTerritory: {
      name: "西周",
      color: "#CD853F",
      polygon: [
        [40, 100], [39, 105], [38, 108], [37, 112], [36, 115],
        [35, 117], [33, 119], [31, 118], [29, 115], [28, 112],
        [27, 110], [26, 107], [27, 104], [29, 100], [31, 98],
        [33, 97], [35, 98], [37, 99], [40, 100]
      ]
    },
    events: [
      "武王伐纣，建立西周，实行分封制与宗法制，定都镐京",
      "周公旦制礼作乐，奠定华夏礼乐文明基础",
      "国人暴动（前841年），共和行政，中国历史有确切纪年之始",
      "周幽王烽火戏诸侯，犬戎攻破镐京，西周灭亡（前771年）",
      "春秋五霸崛起：齐桓公九合诸侯、晋文公退避三舍、楚庄王问鼎中原",
      "孔子周游列国，创立儒学；老子著《道德经》，道家兴起",
      "战国七雄并立，商鞅变法使秦国崛起，百家争鸣达到顶峰",
      "秦始皇嬴政统一六国（前221年），建立中国历史上第一个大一统王朝"
    ],
    emperors: [
      "【西周】武王（开国）→ 成王 → 康王 → 昭王 → 穆王 → 共王 → 懿王 → 孝王 → 夷王",
      "厉王 → 宣王（中兴）→ 幽王（亡国）",
      "【东周·春秋】平王 → 桓王 → 庄王 → 釐王 → 惠王 → 襄王 → 顷王 → 匡王 → 定王",
      "简王 → 灵王 → 景王 → 悼王 → 敬王 → 元王 → 贞定王 → 哀王 → 思王 → 考王",
      "【东周·战国】威烈王 → 安王 → 烈王 → 显王 → 慎靓王 → 赧王（亡国）"
    ],
    contemporary: [
      { name: "亚述帝国", detail: "铁器时代军事强国，征服中东大片地区", lat: 36, lng: 44 },
      { name: "古希腊城邦", detail: "雅典民主制兴起，斯巴达军事化社会", lat: 38, lng: 23 },
      { name: "波斯帝国", detail: "居鲁士大帝建立阿契美尼德王朝", lat: 32, lng: 52 }
    ]
  },
  {
    id: "qin",
    year: -221,
    name: "秦朝",
    dynasty: "秦",
    color: "#FFD700",
    bgColors: ["#100a00", "#201500"],
    chinaTerritory: {
      name: "秦朝",
      color: "#FFD700",
      polygon: [
        [42, 98], [41, 103], [40, 108], [39, 112], [38, 115],
        [36, 118], [34, 120], [32, 121], [30, 120], [28, 118],
        [26, 115], [24, 112], [22, 108], [21, 105], [22, 100],
        [24, 97], [26, 95], [28, 93], [30, 92], [33, 93],
        [36, 95], [39, 96], [42, 98]
      ]
    },
    events: [
      "秦始皇统一六国（前221年），书同文、车同轨、统一度量衡",
      "废分封、设郡县，建立中央集权制度，自称'始皇帝'",
      "修筑万里长城，连接秦、赵、燕三国旧墙，防御匈奴",
      "开凿灵渠，征服百越，疆域南扩至岭南、越南北部",
      "焚书坑儒，严刑峻法，修建阿房宫与骊山陵墓，民怨沸腾",
      "秦始皇东巡途中病逝沙丘（前210年），赵高矫诏赐死扶苏",
      "陈胜吴广大泽乡起义（前209年），揭竿而起，天下响应",
      "巨鹿之战项羽破釜沉舟，刘邦入关中，秦二世而亡（前207年）"
    ],
    emperors: [
      "嬴政（始皇帝，统一六国）→ 胡亥（秦二世，赵高指鹿为马）→ 子婴（降刘邦，亡国）"
    ],
    contemporary: [
      { name: "罗马共和国", detail: "布匿战争击败迦太基，汉尼拔翻越阿尔卑斯山", lat: 42, lng: 12 },
      { name: "塞琉古帝国", detail: "亚历山大帝国继业者，统治叙利亚至波斯", lat: 34, lng: 42 },
      { name: "孔雀王朝", detail: "阿育王统一印度，推广佛教，石柱法令遍布次大陆", lat: 25, lng: 82 }
    ]
  },
  {
    id: "han",
    year: -202,
    name: "汉朝",
    dynasty: "汉",
    color: "#FF4500",
    bgColors: ["#100500", "#200a00"],
    chinaTerritory: {
      name: "汉朝",
      color: "#FF4500",
      polygon: [
        [45, 85], [44, 90], [43, 95], [42, 100], [41, 105],
        [40, 110], [39, 113], [37, 116], [35, 118], [33, 120],
        [30, 121], [28, 119], [25, 117], [22, 114], [20, 110],
        [18, 108], [20, 105], [22, 100], [24, 97], [26, 93],
        [28, 88], [30, 85], [33, 82], [36, 80], [39, 78],
        [42, 80], [45, 85]
      ]
    },
    events: [
      "刘邦建立西汉，定都长安，与民休息，文景之治开创盛世",
      "汉武帝派张骞出使西域（前139年），开辟丝绸之路，连通东西方文明",
      "卫青、霍去病北击匈奴，封狼居胥山，匈奴远遁漠北",
      "罢黜百家、独尊儒术，太学设立，儒学成为官方正统思想",
      "司马迁忍辱著《史记》，中国第一部纪传体通史，鲁迅称'史家之绝唱'",
      "王莽篡汉建新，改制失败，绿林赤眉起义",
      "光武帝刘秀建立东汉，定都洛阳，光武中兴",
      "蔡伦改进造纸术（105年），张衡发明地动仪，科技文化繁荣",
      "黄巾起义（184年），群雄割据，三国鼎立局面形成"
    ],
    emperors: [
      "【西汉】高祖刘邦 → 惠帝刘盈 → 前少帝 → 后少帝 → 文帝刘恒 → 景帝刘启",
      "武帝刘彻（开疆拓土）→ 昭帝刘弗陵 → 宣帝刘询 → 元帝刘奭 → 成帝刘骜",
      "哀帝刘欣 → 平帝刘衎 → 孺子婴（王莽篡位）",
      "【新朝】王莽（改制失败，绿林军杀之）",
      "【东汉】光武帝刘秀 → 明帝刘庄 → 章帝刘炟 → 和帝刘肇 → 殇帝刘隆",
      "安帝刘祜 → 顺帝刘保 → 冲帝刘炳 → 质帝刘缵 → 桓帝刘志 → 灵帝刘宏",
      "少帝刘辩 → 献帝刘协（禅让曹丕，汉亡）"
    ],
    contemporary: [
      { name: "罗马帝国", detail: "屋大维建立元首制，罗马和平时期", lat: 42, lng: 12 },
      { name: "贵霜帝国", detail: "中亚强国，佛教艺术繁荣", lat: 35, lng: 68 },
      { name: "安息帝国", detail: "波斯帕提亚王朝，丝绸之路中转站", lat: 33, lng: 50 }
    ]
  },
  {
    id: "sui_tang",
    year: 618,
    name: "隋唐",
    dynasty: "唐",
    color: "#FF6347",
    bgColors: ["#100000", "#1a0500"],
    chinaTerritory: {
      name: "唐朝",
      color: "#FF6347",
      polygon: [
        [48, 75], [47, 80], [46, 85], [45, 90], [44, 95],
        [43, 100], [42, 105], [40, 110], [38, 114], [36, 117],
        [34, 119], [31, 121], [28, 119], [25, 117], [22, 114],
        [20, 110], [18, 107], [20, 103], [22, 98], [24, 94],
        [26, 90], [28, 86], [30, 82], [33, 78], [36, 75],
        [39, 73], [42, 72], [45, 73], [48, 75]
      ]
    },
    events: [
      "隋文帝杨坚统一南北，结束三百年分裂局面",
      "隋炀帝开凿大运河，连通海河、黄河、淮河、长江、钱塘江五大水系",
      "科举制正式确立，打破门阀世族对官场的垄断",
      "唐太宗李世民玄武门之变即位，贞观之治，被尊为'天可汗'",
      "武则天称帝（690年），改国号为周，中国历史上唯一女皇帝",
      "开元盛世，长安人口超百万，成为世界最大都市，万国来朝",
      "李白、杜甫、王维等诗人群星璀璨，唐诗达到中国文学巅峰",
      "安史之乱（755-763年），安禄山、史思明叛乱，唐朝由盛转衰",
      "黄巢起义（875年），朱温篡唐，五代十国乱世开启"
    ],
    emperors: [
      "【隋】文帝杨坚（开国）→ 炀帝杨广（亡国）→ 恭帝杨侑",
      "【唐】高祖李渊 → 太宗李世民（贞观之治）→ 高宗李治 → 中宗李显 → 睿宗李旦",
      "武则天（改周称帝）→ 中宗李显（复辟）→ 睿宗李旦 → 玄宗李隆基（开元盛世）",
      "肃宗李亨 → 代宗李豫 → 德宗李适 → 顺宗李诵 → 宪宗李纯（元和中兴）",
      "穆宗李恒 → 敬宗李湛 → 文宗李昂 → 武宗李炎 → 宣宗李忱（大中之治）",
      "懿宗李漼 → 僖宗李儇 → 昭宗李晔 → 哀帝李柷（朱温篡唐，亡国）"
    ],
    contemporary: [
      { name: "阿拉伯帝国", detail: "伊斯兰教扩张，阿拔斯王朝黄金时代", lat: 33, lng: 44 },
      { name: "拜占庭帝国", detail: "查士丁尼法典编纂，君士坦丁堡繁荣", lat: 41, lng: 28 },
      { name: "法兰克王国", detail: "查理曼加冕为神圣罗马皇帝", lat: 48, lng: 2 }
    ]
  },
  {
    id: "song",
    year: 960,
    name: "宋朝",
    dynasty: "宋",
    color: "#32CD32",
    bgColors: ["#000a00", "#001500"],
    chinaTerritory: {
      name: "宋朝",
      color: "#32CD32",
      polygon: [
        [38, 105], [37, 108], [36, 112], [35, 115], [34, 117],
        [32, 119], [30, 120], [28, 118], [26, 116], [24, 113],
        [22, 110], [23, 107], [25, 104], [27, 102], [29, 100],
        [31, 99], [33, 100], [35, 102], [37, 104], [38, 105]
      ]
    },
    events: [
      "赵匡胤陈桥兵变（960年），黄袍加身建立北宋，定都开封",
      "杯酒释兵权，重文轻武政策确立，文官政治达到顶峰",
      "王安石变法（1069年），青苗法、保甲法等试图富国强兵",
      "毕昇发明活字印刷术（约1040年），推动知识传播革命",
      "指南针应用于航海，火药武器开始用于军事，三大发明成熟",
      "靖康之变（1127年），金军攻破开封，徽钦二帝被俘，北宋灭亡",
      "南宋偏安江南，岳飞抗金，'精忠报国'成为千古佳话",
      "经济文化高度繁荣，GDP占世界22%-25%，临安（杭州）人口超百万",
      "宋词达到巅峰：苏轼豪放派、李清照婉约派，理学（朱熹）兴起"
    ],
    emperors: [
      "【北宋】太祖赵匡胤 → 太宗赵光义 → 真宗赵恒 → 仁宗赵祯（仁宗盛治）",
      "英宗赵曙 → 神宗赵顼（王安石变法）→ 哲宗赵煦 → 徽宗赵佶（书画皇帝）",
      "钦宗赵桓（靖康之变被俘）",
      "【南宋】高宗赵构 → 孝宗赵昚 → 光宗赵惇 → 宁宗赵扩 → 理宗赵昀",
      "度宗赵禥 → 恭帝赵㬎 → 端宗赵昰 → 卫王赵昺（崖山投海，宋亡）"
    ],
    contemporary: [
      { name: "神圣罗马帝国", detail: "十字军东征时期，教权与皇权争斗", lat: 50, lng: 10 },
      { name: "塞尔柱突厥", detail: "控制中东，曼齐刻尔特战役击败拜占庭", lat: 38, lng: 35 },
      { name: "高丽王朝", detail: "朝鲜半岛统一政权，印刷术发达", lat: 37, lng: 127 }
    ]
  },
  {
    id: "yuan",
    year: 1271,
    name: "元朝",
    dynasty: "元",
    color: "#4169E1",
    bgColors: ["#000510", "#000a20"],
    chinaTerritory: {
      name: "元朝",
      color: "#4169E1",
      polygon: [
        [50, 70], [48, 80], [47, 90], [46, 100], [44, 108],
        [42, 113], [40, 116], [38, 118], [35, 120], [32, 121],
        [28, 119], [25, 117], [22, 114], [20, 110], [18, 106],
        [20, 100], [22, 95], [25, 90], [28, 85], [32, 80],
        [36, 75], [40, 72], [44, 70], [48, 68], [50, 70]
      ]
    },
    events: [
      "成吉思汗统一蒙古各部（1206年），建立蒙古帝国",
      "忽必烈建立元朝（1271年），定都大都（今北京），国号取'大哉乾元'之意",
      "崖山之战（1279年），南宋灭亡，陆秀夫背幼帝跳海殉国",
      "元朝疆域横跨欧亚，面积达1400万平方公里，为历史上最大版图",
      "马可·波罗来华（1275年），《马可·波罗游记》激发欧洲对东方的向往",
      "行省制度创立，奠定中国现代省级行政区划基础",
      "元曲繁荣，关汉卿《窦娥冤》、王实甫《西厢记》传世",
      "红巾军起义（1351年），朱元璋加入义军，元朝统治动摇"
    ],
    emperors: [
      "世祖忽必烈（开国）→ 成宗铁穆耳 → 武宗海山 → 仁宗爱育黎拔力八达",
      "英宗硕德八剌 → 泰宗也孙铁木儿 → 天顺帝阿速吉八 → 文宗图帖睦尔",
      "明宗和世㻋 → 宁宗懿璘质班 → 惠宗（顺帝）妥懽帖睦尔（北逃，元亡）"
    ],
    contemporary: [
      { name: "蒙古帝国", detail: "四大汗国分治，横跨欧亚大陆", lat: 45, lng: 80 },
      { name: "英格兰", detail: "大宪章签署，议会制度萌芽", lat: 51, lng: -1 },
      { name: "马穆鲁克苏丹国", detail: "埃及统治者，击败蒙古西征军", lat: 30, lng: 31 }
    ]
  },
  {
    id: "ming",
    year: 1368,
    name: "明朝",
    dynasty: "明",
    color: "#8B0000",
    bgColors: ["#0a0000", "#150000"],
    chinaTerritory: {
      name: "明朝",
      color: "#8B0000",
      polygon: [
        [45, 85], [44, 90], [43, 95], [42, 100], [41, 105],
        [40, 110], [39, 113], [38, 116], [36, 118], [34, 120],
        [31, 121], [28, 119], [25, 117], [22, 114], [20, 110],
        [18, 108], [20, 105], [22, 100], [24, 96], [26, 93],
        [28, 90], [30, 87], [33, 84], [36, 82], [39, 82],
        [42, 83], [45, 85]
      ]
    },
    events: [
      "朱元璋建立明朝（1368年），驱逐蒙元，恢复汉人统治，定都南京",
      "废除丞相制度，皇权高度集中；设锦衣卫，特务政治开端",
      "永乐帝迁都北京，营建紫禁城，奠定今日故宫格局",
      "郑和七下西洋（1405-1433），率领27000人船队，世界航海史壮举",
      "《永乐大典》编纂（1408年），收录图书七八千种，世界最大百科全书",
      "土木堡之变（1449年），明英宗被瓦剌俘虏，于谦守卫北京",
      "戚继光、俞大猷抗倭，戚家军横扫东南沿海倭寇",
      "万历朝鲜战争（1592-1598），援助朝鲜抗击日本丰臣秀吉入侵",
      "晚明资本主义萌芽，江南市镇经济繁荣，小说（《西游记》《金瓶梅》）兴起"
    ],
    emperors: [
      "太祖朱元璋（开国）→ 惠帝朱允炆 → 成祖朱棣（永乐盛世）→ 仁宗朱高炽",
      "宣宗朱瞻基（仁宣之治）→ 英宗朱祁镇 → 代宗朱祁钰 → 英宗朱祁镇（复辟）",
      "宪宗朱见深 → 孝宗朱祐樘（弘治中兴）→ 武宗朱厚照 → 世宗朱厚熜",
      "穆宗朱载坖 → 神宗朱翊钧（万历三大征）→ 光宗朱常洛 → 熹宗朱由校",
      "思宗朱由检（崇祯，煤山自缢，明亡）"
    ],
    contemporary: [
      { name: "奥斯曼帝国", detail: "攻陷君士坦丁堡，拜占庭灭亡", lat: 41, lng: 28 },
      { name: "西班牙帝国", detail: "大航海时代，哥伦布发现新大陆", lat: 40, lng: -3 },
      { name: "葡萄牙", detail: "达·伽马绕过好望角到达印度", lat: 39, lng: -9 }
    ]
  },
  {
    id: "qing",
    year: 1644,
    name: "清朝",
    dynasty: "清",
    color: "#9932CC",
    bgColors: ["#050010", "#0a0020"],
    chinaTerritory: {
      name: "清朝",
      color: "#9932CC",
      polygon: [
        [50, 75], [48, 80], [47, 85], [46, 90], [45, 95],
        [44, 100], [43, 105], [42, 110], [41, 115], [40, 118],
        [38, 120], [35, 122], [32, 121], [28, 119], [25, 117],
        [22, 114], [20, 110], [18, 108], [20, 103], [22, 98],
        [24, 93], [26, 88], [28, 84], [30, 80], [33, 76],
        [36, 73], [39, 72], [42, 72], [45, 73], [48, 72],
        [50, 75]
      ]
    },
    events: [
      "满清入关（1644年），吴三桂引清兵入关，建立中国最后一个封建王朝",
      "康熙帝擒鳌拜、平三藩、收台湾、亲征噶尔丹，奠定清朝版图",
      "雍正设军机处，推行摊丁入亩、改土归流，强化中央集权",
      "乾隆十全武功，疆域达到1300万平方公里，编纂《四库全书》",
      "鸦片战争（1840年），英国用炮舰打开中国大门，《南京条约》割让香港",
      "太平天国运动（1851-1864），洪秀全起义，内忧外患交织",
      "洋务运动'师夷长技以制夷'，创办江南制造局、北洋水师",
      "甲午战争（1894年）惨败，北洋水师覆没，《马关条约》割让台湾",
      "戊戌变法（198天）失败，八国联军侵华（1900年），《辛丑条约》签订"
    ],
    emperors: [
      "世祖福临（顺治）→ 圣祖玄烨（康熙，61年）→ 世宗胤禛（雍正）",
      "高宗弘历（乾隆，康雍乾盛世）→ 仁宗颙琰（嘉庆）→ 宣宗旻宁（道光，鸦片战争）",
      "文宗奕詝（咸丰）→ 穆宗载淳（同治）→ 德宗载湉（光绪，戊戌变法）",
      "溥仪（宣统，辛亥革命退位，清亡）"
    ],
    contemporary: [
      { name: "大英帝国", detail: "工业革命发源地，日不落帝国", lat: 51, lng: 0 },
      { name: "法兰西帝国", detail: "拿破仑战争，欧洲霸权争夺", lat: 48, lng: 2 },
      { name: "美利坚合众国", detail: "独立建国，西进运动扩张领土", lat: 38, lng: -97 },
      { name: "日本", detail: "明治维新，迅速近代化崛起", lat: 36, lng: 138 }
    ]
  },
  {
    id: "modern",
    year: 1912,
    name: "民国至新中国",
    dynasty: "中华民国 / 中华人民共和国",
    color: "#FF6600",
    bgColors: ["#0a0500", "#1a0a00"],
    chinaTerritory: {
      name: "中华人民共和国",
      color: "#FF6600",
      polygon: [
        [49, 73], [48, 80], [47, 85], [46, 90], [45, 95],
        [44, 100], [43, 105], [42, 110], [41, 115], [40, 118],
        [38, 120], [35, 122], [32, 121], [28, 119], [25, 117],
        [22, 114], [20, 110], [18, 108], [20, 103], [22, 98],
        [24, 93], [26, 88], [28, 84], [30, 80], [33, 76],
        [36, 73], [39, 73], [42, 73], [45, 73], [48, 72],
        [49, 73]
      ]
    },
    events: [
      "辛亥革命（1911年），武昌起义推翻清朝，建立中华民国",
      "袁世凯称帝失败，北洋军阀割据，军阀混战时代",
      "五四运动（1919年），新文化运动兴起，德先生与赛先生传入",
      "中国共产党成立（1921年），南昌起义（1927年），红军长征（1934-1936）",
      "抗日战争（1937-1945），南京大屠杀、台儿庄大捷、百团大战",
      "解放战争（1946-1949），三大战役，国民党败退台湾",
      "中华人民共和国成立（1949年10月1日），毛泽东在天安门城楼宣告",
      "抗美援朝（1950-1953），志愿军入朝作战，保家卫国",
      "改革开放（1978年），邓小平开启经济体制改革，深圳特区设立",
      "香港回归（1997年）、澳门回归（1999年），一国两制实践"
    ],
    emperors: [
      "【民国】孙中山（临时大总统）→ 袁世凯 → 黎元洪 → 冯国璋 → 徐世昌 → 曹锟",
      "蒋介石（国民政府主席/总统）→ 李宗仁（代总统）",
      "【新中国】毛泽东（开国领袖）→ 华国锋 → 邓小平（改革开放总设计师）",
      "江泽民 → 胡锦涛 → 习近平"
    ],
    contemporary: [
      { name: "美苏冷战", detail: "两极格局，核武器对峙", lat: 38, lng: -97 },
      { name: "欧洲一体化", detail: "欧盟成立，欧洲走向联合", lat: 50, lng: 10 },
      { name: "日本经济奇迹", detail: "战后复兴，成为世界第二大经济体", lat: 36, lng: 138 }
    ]
  },
  {
    id: "contemporary",
    year: 2025,
    name: "当代中国",
    dynasty: "中华人民共和国",
    color: "#FF0000",
    bgColors: ["#0a0000", "#150000"],
    chinaTerritory: {
      name: "中华人民共和国",
      color: "#FF0000",
      polygon: [
        [49, 73], [48, 80], [47, 85], [46, 90], [45, 95],
        [44, 100], [43, 105], [42, 110], [41, 115], [40, 118],
        [38, 120], [35, 122], [32, 121], [28, 119], [25, 117],
        [22, 114], [20, 110], [18, 108], [20, 103], [22, 98],
        [24, 93], [26, 88], [28, 84], [30, 80], [33, 76],
        [36, 73], [39, 73], [42, 73], [45, 73], [48, 72],
        [49, 73]
      ]
    },
    events: [
      "GDP超越日本成为世界第二（2010年），制造业产值世界第一",
      "加入WTO（2001年），融入全球经济体系，外贸爆发式增长",
      "北京奥运会（2008年）、上海世博会（2010年），向世界展示中国",
      "一带一路倡议（2013年），连接亚欧非经济走廊，中欧班列开通",
      "嫦娥探月工程、天宫空间站建设，北斗导航系统全球组网",
      "5G技术引领全球（2019年商用），华为、比亚迪等企业崛起",
      "脱贫攻坚战取得全面胜利（2021年），近1亿农村贫困人口脱贫",
      "新能源汽车产销量世界第一，光伏、风电装机容量全球领先"
    ],
    emperors: [
      "习近平（中共中央总书记、国家主席、中央军委主席）"
    ],
    contemporary: [
      { name: "美国", detail: "超级大国，科技与军事霸权", lat: 38, lng: -97 },
      { name: "欧盟", detail: "全球最大经济体之一，气候议程推动者", lat: 50, lng: 10 },
      { name: "印度", detail: "人口第一大国，IT产业崛起", lat: 20, lng: 78 },
      { name: "东盟", detail: "东南亚经济联盟，区域合作深化", lat: 10, lng: 105 }
    ]
  }
];

export function getMapEraByProgress(progress: number): MapEra {
  const index = Math.min(Math.floor(progress / (100 / MAP_ERAS.length)), MAP_ERAS.length - 1);
  return MAP_ERAS[index];
}

export function getMapYearByProgress(progress: number): number {
  const era = getMapEraByProgress(progress);
  return era.year;
}

export function formatMapYear(year: number): string {
  if (year < 0) return `约 ${Math.abs(year)} 年前`;
  return `约 ${year} 年`;
}

// ==========================
// 自定义核心生物着色器 (GLSL)
// ==========================
const bioVertexShader = `
uniform float uTime;
uniform float uFrequency;
uniform float uAmplitude;
uniform float uDistortion;

varying vec2 vUv;
varying vec3 vNormal;
varying vec3 vViewPosition;
varying float vNoise;

// Simplex 3D Noise 
vec4 permute(vec4 x){return mod(((x*34.0)+1.0)*x, 289.0);}
vec4 taylorInvSqrt(vec4 r){return 1.79284291400159 - 0.85373472095314 * r;}
float snoise(vec3 v){ 
  const vec2  C = vec2(1.0/6.0, 1.0/3.0) ;
  const vec4  D = vec4(0.0, 0.5, 1.0, 2.0);
  vec3 i  = floor(v + dot(v, C.yyy) );
  vec3 x0 = v - i + dot(i, C.xxx) ;
  vec3 g = step(x0.yzx, x0.xyz);
  vec3 l = 1.0 - g;
  vec3 i1 = min( g.xyz, l.zxy );
  vec3 i2 = max( g.xyz, l.zxy );
  vec3 x1 = x0 - i1 + 1.0 * C.xxx;
  vec3 x2 = x0 - i2 + 2.0 * C.xxx;
  vec3 x3 = x0 - 1.0 + 3.0 * C.xxx;
  i = mod(i, 289.0 ); 
  vec4 p = permute( permute( permute( 
             i.z + vec4(0.0, i1.z, i2.z, 1.0 ))
           + i.y + vec4(0.0, i1.y, i2.y, 1.0 )) 
           + i.x + vec4(0.0, i1.x, i2.x, 1.0 ));
  float n_ = 1.0/7.0; // N=7
  vec3  ns = n_ * D.wyz - D.xzx;
  vec4 j = p - 49.0 * floor(p * ns.z *ns.z);
  vec4 x_ = floor(j * ns.z);
  vec4 y_ = floor(j - 7.0 * x_ );
  vec4 x = x_ *ns.x + ns.yyyy;
  vec4 y = y_ *ns.x + ns.yyyy;
  vec4 h = 1.0 - abs(x) - abs(y);
  vec4 b0 = vec4( x.xy, y.xy );
  vec4 b1 = vec4( x.zw, y.zw );
  vec4 s0 = floor(b0)*2.0 + 1.0;
  vec4 s1 = floor(b1)*2.0 + 1.0;
  vec4 sh = -step(h, vec4(0.0));
  vec4 a0 = b0.xzyw + s0.xzyw*sh.xxyy ;
  vec4 a1 = b1.xzyw + s1.xzyw*sh.zzww ;
  vec3 p0 = vec3(a0.xy,h.x);
  vec3 p1 = vec3(a0.zw,h.y);
  vec3 p2 = vec3(a1.xy,h.z);
  vec3 p3 = vec3(a1.zw,h.w);
  vec4 norm = taylorInvSqrt(vec4(dot(p0,p0), dot(p1,p1), dot(p2, p2), dot(p3,p3)));
  p0 *= norm.x;
  p1 *= norm.y;
  p2 *= norm.z;
  p3 *= norm.w;
  vec4 m = max(0.6 - vec4(dot(x0,x0), dot(x1,x1), dot(x2,x2), dot(x3,x3)), 0.0);
  m = m * m;
  return 42.0 * dot( m*m, vec4( dot(p0,x0), dot(p1,x1), 
                                dot(p2,x2), dot(p3,x3) ) );
}

void main() {
  vUv = uv;
  
  vec3 noisePos = position * uFrequency + uTime * uDistortion;
  float noiseVal = snoise(noisePos);
  vNoise = noiseVal; // 传递给片段着色器
  
  // 沿法线方向基于噪波产生顶点形变
  vec3 newPosition = position + normal * (noiseVal * uAmplitude);
  
#ifdef INSTANCED
  vec4 instancePos = instanceMatrix * vec4(newPosition, 1.0);
  vec4 mvPosition = modelViewMatrix * instancePos;
  vNormal = normalize(mat3(modelMatrix * instanceMatrix) * normal);
#else
  vec4 mvPosition = modelViewMatrix * vec4(newPosition, 1.0);
  vNormal = normalize(normalMatrix * normal);
#endif
  
  vViewPosition = -mvPosition.xyz;
  gl_Position = projectionMatrix * mvPosition;
}
`;

const bioFragmentShader = `
uniform vec3 uColor;
uniform float uEdgeGlow;

varying vec2 vUv;
varying vec3 vNormal;
varying vec3 vViewPosition;
varying float vNoise;

void main() {
  vec3 normal = normalize(vNormal);
  vec3 viewDir = normalize(vViewPosition);
  
  // 计算菲涅尔效应 (Fresnel)，实现强烈的边缘能量包裹发光
  float fresnel = dot(viewDir, normal);
  fresnel = clamp(1.0 - fresnel, 0.0, 1.0);
  fresnel = pow(fresnel, 3.0);
  
  // 基础色根据噪波产生明暗肌理
  vec3 baseColor = uColor * (0.6 + vNoise * 0.4);
  
  // 边缘辉光叠加
  vec3 glowColor = uColor * fresnel * uEdgeGlow;
  
  gl_FragColor = vec4(baseColor + glowColor, 1.0);
}
`;

// ==========================
// 能量环带专用菲涅尔发光着色器
// ==========================
const energyRingVertexShader = `
varying vec3 vNormal;
varying vec3 vViewPosition;

void main() {
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  vViewPosition = -mvPosition.xyz;
  vNormal = normalize(normalMatrix * normal);
  gl_Position = projectionMatrix * mvPosition;
}
`;

const energyRingFragmentShader = `
uniform vec3 uColor;
varying vec3 vNormal;
varying vec3 vViewPosition;

void main() {
  vec3 normal = normalize(vNormal);
  vec3 viewDir = normalize(vViewPosition);
  
  // 计算菲涅尔效应：视线与法线越垂直，值越接近 1
  float fresnel = dot(viewDir, normal);
  fresnel = clamp(1.0 - fresnel, 0.0, 1.0);
  fresnel = pow(fresnel, 2.0); // 边缘光锐化
  
  // 中心半透明，边缘发光，完全脱离塑料质感
  float alpha = fresnel * 0.9 + 0.1;
  gl_FragColor = vec4(uColor * fresnel * 2.5, alpha);
}
`;

/**
 * 渐变天空盒组件 (Gradient Skybox)
 */
function GradientSkybox({ colorA, colorB }: { colorA: string; colorB: string }) {
  const materialRef = useRef<THREE.ShaderMaterial>(null);
  
  // 利用 THREE.Color 实例方便在 useFrame 中插值
  const targetColorA = useMemo(() => new THREE.Color(), []);
  const targetColorB = useMemo(() => new THREE.Color(), []);

  // 使用 useMemo 初始化 uniforms，绝对不能直接在 JSX 中传递新对象，否则会导致着色器频繁重绘和 Next.js 报错
  const uniforms = useMemo(() => ({
    colorA: { value: new THREE.Color(colorA || "#050505") },
    colorB: { value: new THREE.Color(colorB || "#050505") }
  }), []);

  useFrame(() => {
    try {
      if (materialRef.current) {
        targetColorA.set(colorA || "#050505");
        targetColorB.set(colorB || "#050505");
        // 平滑插值渐变色
        materialRef.current.uniforms.colorA.value.lerp(targetColorA, 0.05);
        materialRef.current.uniforms.colorB.value.lerp(targetColorB, 0.05);
      }
    } catch (e) {
      // 拦截 R3F 渲染中的异常，防止触发 Next.js 错误边界的循环引用打印崩溃
    }
  });

  return (
    <mesh>
      {/* 使用巨大的球体将摄像机包裹起来作为背景 */}
      <sphereGeometry args={[50, 32, 32]} />
      <shaderMaterial 
        ref={materialRef}
        side={THREE.BackSide} // 从内部看
        depthWrite={false}
        uniforms={uniforms}
        vertexShader={`
          varying vec2 vUv;
          void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `}
        fragmentShader={`
          uniform vec3 colorA;
          uniform vec3 colorB;
          varying vec2 vUv;
          void main() {
            // vUv.y 控制上下渐变
            gl_FragColor = vec4(mix(colorB, colorA, vUv.y), 1.0);
          }
        `}
      />
    </mesh>
  );
}

/**
 * 环境粒子系统 (Particle System)
 */
function ParticleSystem({ envState, color, epoch }: { envState: string; color: string; epoch: CosmicEpoch }) {
  const count = 1000;
  
  let activeEnvState = envState;
  if (epoch === "singularity") activeEnvState = "implosion";
  if (epoch === "soup") activeEnvState = "snow";

  
  // 使用 useMemo 预生成粒子的随机初始坐标，避免放入 useState 中导致热更新或 React DevTools 的序列化循环引用问题
  const positions = useMemo(() => {
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 40;
      pos[i * 3 + 1] = (Math.random() - 0.5) * 40;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 40;
    }
    return pos;
  }, []);

  const pointsRef = useRef<THREE.Points>(null);
  const targetColor = useMemo(() => new THREE.Color(), []);

  useFrame((state, delta) => {
    const scaledDelta = delta * gameState.timeScale;
    const t = state.clock.elapsedTime * gameState.timeScale;
    try {
      if (!pointsRef.current) return;
      const posAttr = pointsRef.current.geometry.attributes.position;
      // 关键修复：确保几何体的 position 属性在第一帧已被完全挂载，否则直接 return 防止抛错
      if (!posAttr) return;
      
      // 平滑插值粒子颜色
      const material = pointsRef.current.material as THREE.PointsMaterial;
      if (material && material.color) {
        // 若是暗物质则设为特殊的紫色流光，否则同步生命体颜色
        const envCol = envState === 'implosion' ? '#9d00ff' : (color || '#00ffcc');
        targetColor.set(envCol);
        material.color.lerp(targetColor, 0.05);
      }
      
      let absorbedThisFrame = 0;

      // 每帧在 CPU 端计算并更新粒子的运动轨迹
      for (let i = 0; i < count; i++) {
        let x = posAttr.array[i * 3];
        let y = posAttr.array[i * 3 + 1];
        let z = posAttr.array[i * 3 + 2];

        const distSq = x*x + y*y + z*z;
        const dist = Math.sqrt(distSq);

        // 引力场核心逻辑：如果粒子进入半径为 15.0 的区域内，它将被主生物的引力吸引
        if (dist < 15.0) {
          // 距离越近引力越强
          const pullStrength = 15.0 / (distSq + 1.0);
          const safeDist = Math.max(0.0001, dist);
          x -= (x / safeDist) * pullStrength * scaledDelta;
          y -= (y / safeDist) * pullStrength * scaledDelta;
          z -= (z / safeDist) * pullStrength * scaledDelta;

          // 如果粒子抵达视界中心被吞噬
          if (distSq < 1.0) {
            absorbedThisFrame++;
            // 在远处重新生成粒子
            x = (Math.random() - 0.5) * 40;
            y = (Math.random() - 0.5) * 40;
            z = (Math.random() - 0.5) * 40;
          }
        } else {
          // 原有环境漂浮逻辑
          if (activeEnvState === 'snow') {
            y -= scaledDelta * (epoch === "soup" ? 6 : 2); // 粒子海洋阶段高速流动
            x += Math.sin(t * 0.5 + i) * scaledDelta * (epoch === "soup" ? 1.5 : 0.5);
            z += Math.cos(t * 0.5 + i) * scaledDelta * (epoch === "soup" ? 1.5 : 0.5);
            if (y < -10) y = 10;
          } else if (activeEnvState === 'implosion') {
            const speed = scaledDelta * (epoch === "singularity" ? 20 : 8); // 奇点阶段极速坍缩
            const safeDist = Math.max(0.0001, dist);
            x += (-x / safeDist) * speed;
            y += (-y / safeDist) * speed;
            z += (-z / safeDist) * speed;
          } else {
            y += Math.sin(t * 0.2 + i) * scaledDelta * 0.2;
            x += Math.cos(t * 0.2 + i) * scaledDelta * 0.2;
          }
        }
        
        posAttr.array[i * 3] = x;
        posAttr.array[i * 3 + 1] = y;
        posAttr.array[i * 3 + 2] = z;
      }

      // 更新吞噬状态和闪烁特效
      if (absorbedThisFrame > 0) {
        gameState.absorbedRadiation += absorbedThisFrame;
        gameState.flashIntensity = 1.0; // 触发能量光晕爆闪
      }

      posAttr.needsUpdate = true;
    } catch (e) {
      // 静默拦截帧循环错误
    }
  });

  return (
    <points ref={pointsRef}>
      <bufferGeometry>
        <bufferAttribute 
          attach="attributes-position" 
          count={count} 
          array={positions} 
          itemSize={3} 
        />
      </bufferGeometry>
      <pointsMaterial 
        size={0.08} 
        transparent 
        opacity={0.8}
        blending={THREE.AdditiveBlending}
        depthWrite={false}
      />
    </points>
  );
}

/**
 * 自主能量碎屑系统 (Energy Debris)
 * 生成细小的微光碎屑，会被主生命体缓慢吸引并吞噬
 */
function EnergyDebris() {
  const count = 150;
  const positions = useMemo(() => {
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 25;
      pos[i * 3 + 1] = (Math.random() - 0.5) * 25;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 25;
    }
    return pos;
  }, []);

  const pointsRef = useRef<THREE.Points>(null);

  useFrame((state, delta) => {
    const scaledDelta = delta * gameState.timeScale;
    try {
      if (!pointsRef.current) return;
      const posAttr = pointsRef.current.geometry.attributes.position;
      if (!posAttr) return;

      for (let i = 0; i < count; i++) {
        let x = posAttr.array[i * 3];
        let y = posAttr.array[i * 3 + 1];
        let z = posAttr.array[i * 3 + 2];

        const dist = Math.sqrt(x*x + y*y + z*z);
        // 核心吞噬判定半径为 1.5
        if (dist < 1.5 || isNaN(dist)) {
          // 增加吞噬数量
          gameState.consumedDebris += 1;
          
          // 在远处重新生成碎屑
          x = (Math.random() - 0.5) * 25;
          y = (Math.random() - 0.5) * 25;
          z = (Math.random() - 0.5) * 25;
        } else {
          // 缓慢向中心引力点(0,0,0)移动
          const speed = scaledDelta * 1.5;
          x += (-x / dist) * speed;
          y += (-y / dist) * speed;
          z += (-z / dist) * speed;
          
          // 附加轻微的自主随机漂浮感，使其看起来更自然
          x += Math.sin(state.clock.elapsedTime * gameState.timeScale * 0.5 + i) * 0.01;
          y += Math.cos(state.clock.elapsedTime * gameState.timeScale * 0.5 + i) * 0.01;
        }

        posAttr.array[i * 3] = x;
        posAttr.array[i * 3 + 1] = y;
        posAttr.array[i * 3 + 2] = z;
      }
      posAttr.needsUpdate = true;
    } catch (e) {}
  });

  return (
    <points ref={pointsRef}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" count={count} array={positions} itemSize={3} />
      </bufferGeometry>
      <pointsMaterial 
        size={0.04} 
        color="#ffffff" 
        transparent 
        opacity={0.7}
        blending={THREE.AdditiveBlending}
        depthWrite={false}
      />
    </points>
  );
}

/**
 * 动态后期处理组件 (Post Processing)
 * 使用模块级变量隐藏 effect 实例，绝对禁止将其存入 useRef。
 * 这是因为 Next.js Turbopack 会在开发环境下遍历组件的 useRef 并尝试进行 JSON.stringify，
 * 而 EffectComposer 生成的 THREE.Texture 包含原生图像缓冲与 WebGL 循环引用，会导致 Next.js 直接崩溃！
 */
let bloomEffectInstance: any = null;
let caEffectInstance: any = null;

function PostEffects({ envState }: { envState: string }) {
  const targetOffset = useMemo(() => new THREE.Vector2(0, 0), []);
  // 避免在组件 props 中传递内联数组导致 EffectComposer 依赖发生改变而每帧抛错
  const initialOffset = useMemo(() => new THREE.Vector2(0, 0), []);

  useFrame((state, delta) => {
    try {
      // 1. Bloom 呼吸效果
      if (bloomEffectInstance) {
        const time = state.clock.elapsedTime * gameState.timeScale;
        // 基础 intensity 1.5，加一层正弦波实现呼吸感
        bloomEffectInstance.intensity = 1.5 + Math.sin(time * 3) * 0.5;
      }

      // 2. Chromatic Aberration 能量过载色散
      if (caEffectInstance) {
        if (envState === 'implosion') {
          // 暗物质吸附时，色散偏大，并且带有一定的不规则抖动（Jitter）
          const jitter = (Math.random() - 0.5) * 0.005;
          targetOffset.set(0.015 + jitter, 0.015 - jitter);
        } else {
          // 平常状态无色散
          targetOffset.set(0, 0);
        }
        
        // 平滑过渡色散值
        if (caEffectInstance.offset) {
          caEffectInstance.offset.x += (targetOffset.x - caEffectInstance.offset.x) * (0.1 * gameState.timeScale);
          caEffectInstance.offset.y += (targetOffset.y - caEffectInstance.offset.y) * (0.1 * gameState.timeScale);
        }
      }
    } catch (e) {
      // 静默拦截
    }
  });

  return (
    <EffectComposer>
      <Bloom 
        ref={(inst) => { bloomEffectInstance = inst; }}
        luminanceThreshold={0.5} 
        mipmapBlur 
        intensity={1.5} 
      />
      {/* 径向色散 */}
      <ChromaticAberration
        ref={(inst) => { caEffectInstance = inst; }}
        offset={initialOffset}
      />
    </EffectComposer>
  );
}

// ==========================
// 动态伴星碎片与电光连线阵列 (Satellites)
// ==========================
function Satellites({ layout, color }: { layout: string; color: string }) {
  const count = 5;
  const spheresRef = useRef<(THREE.Mesh | null)[]>([]);
  const linesRef = useRef<THREE.LineSegments>(null);
  
  // 最大可能的线段顶点数：每个碎片与其他碎片有连线，C(5,2)=10条线，20个顶点，每个顶点3个浮点数（X,Y,Z），共60个。
  const linePositions = useMemo(() => new Float32Array(60), []);

  useFrame((state, delta) => {
    const t = state.clock.elapsedTime * gameState.timeScale;
    let lineIndex = 0;
    
    // 1. 动态解算伴星碎片的三维位置
    for (let i = 0; i < count; i++) {
      const mesh = spheresRef.current[i];
      if (!mesh) continue;

      if (layout === 'orbit') {
        // 环绕轨道：像行星的卫星一样有秩序地转动
        const angle = (i / count) * Math.PI * 2 + t * 0.8;
        const radius = 2.8;
        mesh.position.set(Math.cos(angle) * radius, Math.sin(t * 1.5 + i) * 0.5, Math.sin(angle) * radius);
      } else if (layout === 'lattice') {
        // 晶格阵列：以斐波那契球面算法形成类似多面体结晶的排布并缓慢自转
        const radius = 2.5 + Math.sin(t * 2 + i) * 0.2;
        const val = -1 + (2 * i) / (count - 1);
        const phi = Math.acos(Math.max(-1, Math.min(1, val))); // 防止浮点误差导致 NaN
        const theta = Math.sqrt(count * Math.PI) * phi;
        mesh.position.set(
          radius * Math.cos(theta + t*0.5) * Math.sin(phi),
          radius * Math.sin(theta + t*0.5) * Math.sin(phi),
          radius * Math.cos(phi)
        );
      } else { 
        // 随机漂浮 (float)：能量过载失去控制时的杂乱无章游荡
        const radius = 3.2;
        mesh.position.x = Math.sin(t * 0.6 + i * 2.1) * radius;
        mesh.position.y = Math.cos(t * 0.4 + i * 1.3) * radius;
        mesh.position.z = Math.sin(t * 0.5 + i * 3.5) * radius;
      }
    }

    // 2. 根据碎片间距生成动态的能量连接闪电网 (Lines)
    for (let i = 0; i < count; i++) {
      for (let j = i + 1; j < count; j++) {
        const meshA = spheresRef.current[i];
        const meshB = spheresRef.current[j];
        if (meshA && meshB) {
          const dist = meshA.position.distanceTo(meshB.position);
          // 只有当距离足够近时，两个碎片之间才会“拉弧”导电
          if (dist < 5.0) {
            linePositions[lineIndex++] = meshA.position.x;
            linePositions[lineIndex++] = meshA.position.y;
            linePositions[lineIndex++] = meshA.position.z;
            linePositions[lineIndex++] = meshB.position.x;
            linePositions[lineIndex++] = meshB.position.y;
            linePositions[lineIndex++] = meshB.position.z;
          }
        }
      }
    }

    if (linesRef.current) {
      const posAttr = linesRef.current.geometry.attributes.position as THREE.BufferAttribute;
      posAttr.needsUpdate = true;
      // 动态更新线条渲染数量，形成电弧闪烁感
      linesRef.current.geometry.setDrawRange(0, lineIndex / 3);
    }
  });

  return (
    <group>
      {Array.from({ length: count }).map((_, i) => (
        <Sphere 
          key={i} 
          args={[0.15, 16, 16]} 
          ref={(el) => { spheresRef.current[i] = el; }}
        >
          <meshStandardMaterial color={color} emissive={color} emissiveIntensity={2.5} />
        </Sphere>
      ))}
      {/* 使用 lineSegments 和原生的 bufferGeometry 直接向 GPU 写入坐标 */}
      <lineSegments ref={linesRef}>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" count={20} array={linePositions} itemSize={3} />
        </bufferGeometry>
        <lineBasicMaterial color={color} transparent opacity={0.6} blending={THREE.AdditiveBlending} />
      </lineSegments>
    </group>
  );
}

/**
 * 原始生命组件 (Primitive Life)
 * 代表着游戏里的核心生命体，通过 GSAP 监听 targetProps 平滑过渡效果
 */
function PrimitiveLife({
  targetColor,
  targetScale,
  targetSpeed,
  shaderParameter,
  appendages,
  satelliteLayout,
  nodeFormation,
  epoch
}: { 
  targetColor: string; 
  targetScale: number; 
  targetSpeed: number;
  shaderParameter: {
    frequency: number;
    amplitude: number;
    distortion: number;
    edgeGlow: number;
  };
  appendages: string[];
  satelliteLayout: string;
  nodeFormation: string;
  epoch: CosmicEpoch;
}) {
  const isSingularity = epoch === "singularity";
  const isPaleBlueDot = epoch === "pale_blue_dot";
  const isGalactic = epoch === "galactic";

  // 以纪元预设为主，AI 值为辅进行混合
  const preset = EPOCH_PRESETS[epoch];
  const activeColor = preset.color;
  const activeSatelliteLayout = epoch === "first_stars" ? "lattice" : satelliteLayout;
  const activeNodeFormation = preset.nodeFormation;
  const groupRef = useRef<THREE.Group>(null);
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const wovenLinesRef = useRef<THREE.LineSegments>(null);
  const materialRef = useRef<THREE.ShaderMaterial>(null);
  
  // 用于存放动态生成附属器官的 Refs
  const ringsRef = useRef<THREE.Group>(null);
  const shellRef = useRef<THREE.Mesh>(null);
  const tentaclesRef = useRef<THREE.Group>(null);
  
  const speedRef = useRef({ value: 1.0 });
  const targetGroupScale = useMemo(() => new THREE.Vector3(1, 1, 1), []);
  
  const nodeCount = 100;
  const tempObj = useMemo(() => new THREE.Object3D(), []);
  const linePositions = useMemo(() => new Float32Array(nodeCount * nodeCount * 3), []);
  const positionsCache = useMemo(() => Array.from({length: nodeCount}).map(() => new THREE.Vector3()), []);

  // 预生成初始化 Uniforms 避免重绘 —— 使用纪元预设着色器参数
  const uniforms = useMemo(() => ({
    uTime: { value: 0 },
    uColor: { value: new THREE.Color(activeColor) },
    uFrequency: { value: preset.shaderParameter.frequency },
    uAmplitude: { value: preset.shaderParameter.amplitude },
    uDistortion: { value: preset.shaderParameter.distortion },
    uEdgeGlow: { value: preset.shaderParameter.edgeGlow }
  }), []);

  // 能量环带专属 Uniforms
  const ringUniforms = useMemo(() => ({
    uColor: { value: new THREE.Color(activeColor) }
  }), []);

  // NOTE: 监听指令带来的属性变化，使用 GSAP 实现平滑过渡
  useEffect(() => {
    // 使用 gsap.context 包装所有动画，确保在热更新或组件卸载时彻底清理，防止操作已销毁的 WebGL 对象报错
    let ctx = gsap.context(() => {
      try {
        if (meshRef.current && materialRef.current) {
        // 1. 平滑改变缩放比例 (Scale) —— 使用纪元预设的缩放值
        gsap.to(meshRef.current.scale, {
          x: preset.scale,
          y: preset.scale,
          z: preset.scale,
          duration: 2,
          ease: "power2.out"
        });

        // 2. 平滑改变材质的基础色 (Color)
        const targetC = new THREE.Color(activeColor);
        gsap.to(materialRef.current.uniforms.uColor.value, {
          r: targetC.r,
          g: targetC.g,
          b: targetC.b,
          duration: 2,
          ease: "power2.out"
        });
        gsap.to(ringUniforms.uColor.value, {
          r: targetC.r,
          g: targetC.g,
          b: targetC.b,
          duration: 2,
          ease: "power2.out"
        });

        // 3. 平滑改变速度乘数 (Speed)
        gsap.to(speedRef.current, {
          value: targetSpeed,
          duration: 2,
          ease: "power2.out"
        });

        // 4. 将纪元预设的 Shader 参数应用到自定义材质上
        gsap.to(materialRef.current.uniforms.uFrequency, { value: preset.shaderParameter.frequency, duration: 2, ease: "power2.out" });
        gsap.to(materialRef.current.uniforms.uAmplitude, { value: preset.shaderParameter.amplitude, duration: 2, ease: "power2.out" });
        gsap.to(materialRef.current.uniforms.uDistortion, { value: preset.shaderParameter.distortion, duration: 2, ease: "power2.out" });
        gsap.to(materialRef.current.uniforms.uEdgeGlow, { value: preset.shaderParameter.edgeGlow, duration: 2, ease: "power2.out" });
      }
    } catch (e) {}
    });
    
    // 清理动画上下文
    return () => ctx.revert();
  }, [targetColor, targetScale, targetSpeed, shaderParameter, epoch]);

  // 添加缓慢旋转和表面波动的动态效果
  useFrame((state, delta) => {
    try {
      if (meshRef.current) {
        const currentSpeed = speedRef.current.value;
        const t = state.clock.elapsedTime * currentSpeed * gameState.timeScale;
        
        // 更新 100 个核心子节点的位置，实现由 AI 控制的宏大阵型
        for (let i = 0; i < nodeCount; i++) {
          let x = 0, y = 0, z = 0;
          
          if (activeNodeFormation === "double_helix") {
            const radius = 1.5;
            const angle = (i / nodeCount) * Math.PI * 4 + t;
            const yOffset = (i - nodeCount/2) * 0.05;
            const phase = i % 2 === 0 ? 0 : Math.PI;
            x = Math.cos(angle + phase) * radius;
            y = yOffset;
            z = Math.sin(angle + phase) * radius;
          } else if (activeNodeFormation === "mobius") {
            const u = (i / nodeCount) * Math.PI * 2 + t * 0.5;
            const v = ((i % 10) / 10 - 0.5) * 1.5;
            x = 1.5 * (1 + v * Math.cos(u/2)) * Math.cos(u);
            y = 1.5 * (1 + v * Math.cos(u/2)) * Math.sin(u);
            z = 1.5 * v * Math.sin(u/2);
          } else if (activeNodeFormation === 'spiral') {
            // 星系演化阶段专属：双旋臂阵型
            const angle = i * 0.2 + t * 0.8;
            const radius = (i / nodeCount) * 4.0;
            const armOffset = (i % 2) * Math.PI; 
            x = Math.cos(angle + armOffset) * radius;
            y = (Math.random() - 0.5) * 0.4 * radius;
            z = Math.sin(angle + armOffset) * radius;
          } else if (activeNodeFormation === 'sphere') {
            // 蓝色行星阶段专属：完美的球体阵列
            const val = -1 + (2 * i) / (nodeCount - 1);
            const phi = Math.acos(Math.max(-1, Math.min(1, val)));
            const theta = Math.sqrt(nodeCount * Math.PI) * phi;
            const radius = 1.8;
            x = radius * Math.cos(theta) * Math.sin(phi);
            y = radius * Math.sin(theta) * Math.sin(phi);
            z = radius * Math.cos(phi);
          } else { // quantum (量子纠缠)
            x = Math.sin(t * 1.2 + i * 2.1) * 2.0;
            y = Math.cos(t * 0.8 + i * 1.5) * 2.0;
            z = Math.sin(t * 1.5 + i * 3.2) * 2.0;
          }
          
          tempObj.position.set(x, y, z);
          // 单个子节点自身的微观旋转
          tempObj.rotation.set(t + i, t * 0.5 + i, 0);
          tempObj.updateMatrix();
          meshRef.current.setMatrixAt(i, tempObj.matrix);
          
          positionsCache[i].copy(tempObj.position);
        }
        meshRef.current.instanceMatrix.needsUpdate = true;

        // 【维度编织网】检测：如果日志中提及能量转化率极高，启动高频激光连线
        const isWovenNet = gameState.latestDescription?.includes("99.999");
        if (wovenLinesRef.current) {
          let lineIndex = 0;
          if (isWovenNet) {
            for (let i = 0; i < nodeCount; i++) {
              for (let j = i + 1; j < nodeCount; j++) {
                if (positionsCache[i].distanceTo(positionsCache[j]) < 1.2) {
                  linePositions[lineIndex++] = positionsCache[i].x;
                  linePositions[lineIndex++] = positionsCache[i].y;
                  linePositions[lineIndex++] = positionsCache[i].z;
                  linePositions[lineIndex++] = positionsCache[j].x;
                  linePositions[lineIndex++] = positionsCache[j].y;
                  linePositions[lineIndex++] = positionsCache[j].z;
                }
              }
            }
          }
          const posAttr = wovenLinesRef.current.geometry.attributes.position as THREE.BufferAttribute;
          posAttr.needsUpdate = true;
          wovenLinesRef.current.geometry.setDrawRange(0, lineIndex / 3);
        }
        
        // 传递时间参数给自定义 Shader，驱动子节点表面的流体形变
        if (materialRef.current) {
          materialRef.current.uniforms.uTime.value += delta * currentSpeed * gameState.timeScale;
        }
        
        // 自主生长逻辑：根据吞噬碎屑数量动态膨胀 group 层级（与指令引发的 mesh 层级 Scale 互不干扰）
        if (groupRef.current) {
          const bonus = (gameState.consumedDebris + gameState.absorbedRadiation * 0.05) * 0.002;
          targetGroupScale.set(1 + bonus, 1 + bonus, 1 + bonus);
          groupRef.current.scale.lerp(targetGroupScale, 0.05 * gameState.timeScale);
        }

        // 吞噬粒子带来的能量暴击光效处理
        if (gameState.flashIntensity > 0) {
          gameState.flashIntensity -= delta * 3.0 * gameState.timeScale; // 快速衰减
          if (gameState.flashIntensity < 0) gameState.flashIntensity = 0;
          if (materialRef.current) {
            // 将 edgeGlow 瞬间拉高制造发光冲击波
            materialRef.current.uniforms.uEdgeGlow.value = shaderParameter.edgeGlow + gameState.flashIntensity * 4.0;
          }
        } else {
          if (materialRef.current) {
            // 平滑恢复 AI 给定的原始辉光强度
            materialRef.current.uniforms.uEdgeGlow.value += (shaderParameter.edgeGlow - materialRef.current.uniforms.uEdgeGlow.value) * (0.1 * gameState.timeScale);
          }
        }

        // 附属器官独立运动逻辑
        if (ringsRef.current) {
          ringsRef.current.rotation.x += delta * 0.5 * currentSpeed * gameState.timeScale;
          ringsRef.current.rotation.y += delta * 0.3 * currentSpeed * gameState.timeScale;
        }
        if (shellRef.current) {
          shellRef.current.rotation.y -= delta * 0.2 * currentSpeed * gameState.timeScale;
          shellRef.current.rotation.z += delta * 0.1 * currentSpeed * gameState.timeScale;
        }
        if (tentaclesRef.current) {
          // 触须组件像海草一样轻微摇曳
          tentaclesRef.current.rotation.x = Math.sin(state.clock.elapsedTime * gameState.timeScale) * 0.05;
        }
      }
    } catch (e) {}
  });

  // 纪元预设附肢 + AI 附肢合并
  const mergedAppendages = [...new Set([...preset.appendages, ...appendages])];
  const hasRings = mergedAppendages.includes("rings");
  const hasCore = mergedAppendages.includes("core");
  const hasShell = mergedAppendages.includes("shell");
  const hasTentacles = mergedAppendages.includes("tentacles");
  const hasSatellites = mergedAppendages.includes("satellites");

  return (
    <group ref={groupRef}>
      {/* 高亮小伴星碎片阵列 */}
      {hasSatellites && (
        <Satellites layout={activeSatelliteLayout} color={activeColor} />
      )}

      {/* 核心碎片 (Core) - 高亮的极小内层球体 */}
      {hasCore && (
        <Sphere args={[0.3, 32, 32]}>
          <meshBasicMaterial color="#ffffff" />
        </Sphere>
      )}

      {/* 核心分裂的 100 个微型子节点阵列 (InstancedMesh) */}
      <instancedMesh ref={meshRef} args={[undefined, undefined, 100]} scale={1.5}>
        {/* 使用更小的球体作为基础粒子 */}
        <sphereGeometry args={[0.2, 32, 32]} />
        <shaderMaterial
          ref={materialRef}
          vertexShader={bioVertexShader}
          fragmentShader={bioFragmentShader}
          uniforms={uniforms}
          transparent={true}
          // 在有高亮内核碎片时，稍微有些透射
          depthWrite={!hasCore}
        />
      </instancedMesh>

      {/* 维度编织网 (Woven Net) */}
      <lineSegments ref={wovenLinesRef}>
        <bufferGeometry>
          {/* bufferAttribute 大小: count * count * 3 -> 100 * 100 * 3 = 30000 floats，即 10000 顶点 */}
          <bufferAttribute attach="attributes-position" count={10000} array={linePositions} itemSize={3} />
        </bufferGeometry>
        <lineBasicMaterial color={activeColor} transparent opacity={0.8} blending={THREE.AdditiveBlending} />
      </lineSegments>

      {/* 环绕带 (Rings) - 已升级为菲涅尔能量体质感 */}
      {hasRings && (
        <group ref={ringsRef}>
          <Torus args={[2.5, 0.05, 32, 100]} rotation={[Math.PI / 2, 0, 0]}>
            <shaderMaterial 
              vertexShader={energyRingVertexShader} 
              fragmentShader={energyRingFragmentShader} 
              uniforms={ringUniforms} 
              transparent={true} 
              blending={THREE.AdditiveBlending}
              depthWrite={false}
            />
          </Torus>
          <Torus args={[3.2, 0.03, 32, 100]} rotation={[Math.PI / 3, Math.PI / 4, 0]}>
            <shaderMaterial 
              vertexShader={energyRingVertexShader} 
              fragmentShader={energyRingFragmentShader} 
              uniforms={ringUniforms} 
              transparent={true} 
              blending={THREE.AdditiveBlending}
              depthWrite={false}
            />
          </Torus>
        </group>
      )}

      {/* 引力透镜 (Gravitational Lensing) 特效 - 模拟空间拉伸 */}
      <Sphere args={[2.8, 64, 64]}>
        <MeshTransmissionMaterial 
          backside={false} 
          thickness={1.5} 
          ior={1.2} 
          chromaticAberration={0.15} 
          distortion={0.5} 
          distortionScale={0.3} 
          temporalDistortion={0.1} 
          transparent={true} 
          opacity={1} 
        />
      </Sphere>

      {/* 外层防护骨架 (Shell) */}
      {hasShell && (
        <Icosahedron ref={shellRef} args={[2.2, 1]}>
          <meshStandardMaterial color={activeColor} wireframe={true} emissive={activeColor} emissiveIntensity={0.5} transparent opacity={0.3} />
        </Icosahedron>
      )}

      {/* 能量触须 (Tentacles) */}
      {hasTentacles && (
        <group ref={tentaclesRef}>
          {Array.from({ length: 8 }).map((_, i) => (
            <group key={i} rotation={[Math.random() * Math.PI * 2, Math.random() * Math.PI * 2, 0]}>
              <mesh position={[0, 1.8, 0]}>
                {/* 使用修长的胶囊体充当伸展出的能量刺/触手 */}
                <cylinderGeometry args={[0.01, 0.06, 1.2, 8]} />
                <meshStandardMaterial color={activeColor} emissive={activeColor} emissiveIntensity={1.5} />
              </mesh>
            </group>
          ))}
        </group>
      )}
    </group>
  );
}

// 进化日志的类型定义
interface LogItem {
  id: string;
  command: string;
  details?: string;
  timestamp: Date;
}

/**
 * 带有阻尼惯性和呼吸晃动感的摄像机绑定组件
 */
function CameraRig() {
  const controlsRef = useRef<any>(null);
  
  const localTime = useRef(0);
  useFrame((state, delta) => {
    localTime.current += delta * gameState.timeScale;
    try {
      if (controlsRef.current) {
        const t = localTime.current;
        // 在微小范围内缓慢移动目标点，营造庞然大物的呼吸感
        controlsRef.current.target.y = Math.sin(t * 0.5) * 0.1;
        controlsRef.current.target.x = Math.cos(t * 0.4) * 0.05;
        // 由于开启了 damping，必须在 useFrame 中 update
        controlsRef.current.update();
      }
    } catch (e) {}
  });

  return (
    <OrbitControls 
      ref={controlsRef} 
      enableZoom={true} 
      enablePan={false} 
      enableDamping={true} 
      dampingFactor={0.02} // 极低的阻尼因子，实现拖拽时“由于能量巨大的视角延迟感”
      autoRotate={false} 
    />
  );
}

// ==========================
// 3D 地球仪组件 —— 展示中国版图变化与世界文明标记
// ==========================
function EarthGlobe({ currentEra }: {
  currentEra: MapEra;
}) {
  const globeRef = useRef<THREE.Mesh>(null);
  const territoryRef = useRef<THREE.Group>(null);
  const markersRef = useRef<THREE.Group>(null);

  // 将经纬度转换为 3D 球面坐标
  const latLngToVector3 = (lat: number, lng: number, radius: number): THREE.Vector3 => {
    const phi = (90 - lat) * (Math.PI / 180);
    const theta = (lng + 180) * (Math.PI / 180);
    return new THREE.Vector3(
      -radius * Math.sin(phi) * Math.cos(theta),
      radius * Math.cos(phi),
      radius * Math.sin(phi) * Math.sin(theta)
    );
  };

  // 从多边形经纬度坐标生成球面网格几何体
  const createTerritoryGeometry = (polygon: [number, number][], radius: number): THREE.BufferGeometry => {
    const points3D = polygon.map(([lat, lng]) => latLngToVector3(lat, lng, radius));

    // 使用三角形扇形分解多边形
    const vertices: number[] = [];
    const center = new THREE.Vector3();
    points3D.forEach(p => center.add(p));
    center.divideScalar(points3D.length);
    center.normalize().multiplyScalar(radius);

    for (let i = 0; i < points3D.length; i++) {
      const next = (i + 1) % points3D.length;
      vertices.push(center.x, center.y, center.z);
      vertices.push(points3D[i].x, points3D[i].y, points3D[i].z);
      vertices.push(points3D[next].x, points3D[next].y, points3D[next].z);
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    geometry.computeVertexNormals();
    return geometry;
  };

  // 从多边形经纬度坐标生成轮廓线几何体
  const createBorderGeometry = (polygon: [number, number][], radius: number): THREE.BufferGeometry => {
    const points3D = polygon.map(([lat, lng]) => latLngToVector3(lat, lng, radius + 0.01));
    points3D.push(points3D[0]); // 闭合多边形

    const vertices: number[] = [];
    for (let i = 0; i < points3D.length - 1; i++) {
      vertices.push(points3D[i].x, points3D[i].y, points3D[i].z);
      vertices.push(points3D[i + 1].x, points3D[i + 1].y, points3D[i + 1].z);
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    return geometry;
  };

  // 预生成版图几何体（使用 useMemo 避免每帧重算）
  const territoryGeometry = useMemo(
    () => createTerritoryGeometry(currentEra.chinaTerritory.polygon, 2.005),
    [currentEra.id]
  );
  const borderGeometry = useMemo(
    () => createBorderGeometry(currentEra.chinaTerritory.polygon, 2.005),
    [currentEra.id]
  );

  // 预生成经纬线几何体
  const gridGeometry = useMemo(() => {
    const vertices: number[] = [];
    const r = 2.002; // 略高于球面
    const segments = 64;

    // 纬线（每隔 30 度）
    for (let lat = -60; lat <= 60; lat += 30) {
      const phi = (90 - lat) * (Math.PI / 180);
      for (let i = 0; i < segments; i++) {
        const t1 = (i / segments) * Math.PI * 2;
        const t2 = ((i + 1) / segments) * Math.PI * 2;
        vertices.push(
          -r * Math.sin(phi) * Math.cos(t1), r * Math.cos(phi), r * Math.sin(phi) * Math.sin(t1),
          -r * Math.sin(phi) * Math.cos(t2), r * Math.cos(phi), r * Math.sin(phi) * Math.sin(t2)
        );
      }
    }

    // 经线（每隔 30 度）
    for (let lng = -180; lng < 180; lng += 30) {
      const theta = (lng + 180) * (Math.PI / 180);
      for (let i = 0; i < segments; i++) {
        const p1 = (i / segments) * Math.PI;
        const p2 = ((i + 1) / segments) * Math.PI;
        vertices.push(
          -r * Math.sin(p1) * Math.cos(theta), r * Math.cos(p1), r * Math.sin(p1) * Math.sin(theta),
          -r * Math.sin(p2) * Math.cos(theta), r * Math.cos(p2), r * Math.sin(p2) * Math.sin(theta)
        );
      }
    }

    // 赤道（加粗）
    for (let i = 0; i < segments; i++) {
      const t1 = (i / segments) * Math.PI * 2;
      const t2 = ((i + 1) / segments) * Math.PI * 2;
      vertices.push(
        -r * Math.cos(t1), 0, r * Math.sin(t1),
        -r * Math.cos(t2), 0, r * Math.sin(t2)
      );
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    return geometry;
  }, []);

  // 赤道单独高亮
  const equatorGeometry = useMemo(() => {
    const vertices: number[] = [];
    const r = 2.003;
    const segments = 96;
    for (let i = 0; i < segments; i++) {
      const t1 = (i / segments) * Math.PI * 2;
      const t2 = ((i + 1) / segments) * Math.PI * 2;
      vertices.push(-r * Math.cos(t1), 0, r * Math.sin(t1), -r * Math.cos(t2), 0, r * Math.sin(t2));
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    return geo;
  }, []);

  // 世界地图纹理（Canvas 绘制的正轴等距圆柱投影纹理）
  const worldMapTexture = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 2048;
    canvas.height = 1024;
    const ctx = canvas.getContext('2d')!;

    // 深海蓝底色
    ctx.fillStyle = '#0a1a2a';
    ctx.fillRect(0, 0, 2048, 1024);

    // 经纬度转像素坐标 (equirectangular projection)
    const toPixel = (lat: number, lng: number): [number, number] => {
      const x = ((lng + 180) / 360) * 2048;
      const y = ((90 - lat) / 180) * 1024;
      return [x, y];
    };

    // 绘制填充多边形
    const drawContinent = (coords: [number, number][], fillColor: string, strokeColor: string, lineWidth: number) => {
      ctx.beginPath();
      const [sx, sy] = toPixel(coords[0][0], coords[0][1]);
      ctx.moveTo(sx, sy);
      for (let i = 1; i < coords.length; i++) {
        const [px, py] = toPixel(coords[i][0], coords[i][1]);
        ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fillStyle = fillColor;
      ctx.fill();
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = lineWidth;
      ctx.stroke();
    };

    // 大洲坐标数据 [lat, lng]
    const africa: [number, number][] = [
      [37.3,-10],[36.8,-2],[35.8,0],[35.5,5],[35,8],[34.5,10],[33,12],[32.5,13],[32,15],[31.5,18],[31,20],[30.5,25],[31,25.5],[31.5,25.5],[32,25],[32.3,24],[32,23.5],[31.5,25],[31,27],[30.5,29],[30,31],[31,32],[31.5,32],[32,33.5],[30,32.5],[28,33],[26,34],[24,35],[22,37],[20,38],[18,40],[15,42],[12,44],[10,45],[8,44],[5,42],[2,42],[0,42],[-2,41],[-5,40],[-8,38],[-10,37],[-12,35],[-15,32],[-17,30],[-20,28],[-22,27],[-25,28],[-28,30],[-30,30.5],[-32,28],[-33,27],[-34,26],[-34.5,25],[-34,22],[-33,20],[-32,18],[-31,17],[-29,16],[-27,15.5],[-25,15],[-22,14],[-20,13],[-18,12],[-16,12],[-14,12.5],[-12,14],[-10,13],[-8,13],[-6,12],[-4,10],[-2,10],[0,10],[2,9.5],[4,8],[5,5],[5.5,3],[5,1],[5.5,0],[6,-2],[6.5,-5],[5,-7],[4.5,-7.5],[5,-8],[4,-8.5],[4.5,-9],[5,-10],[6,-11],[7,-12],[8,-13],[10,-15],[12,-16],[14,-17],[16,-16.5],[18,-16],[20,-17],[22,-16.5],[24,-15.5],[26,-14],[28,-13],[30,-10],[32,-8],[34,-5],[35,-3],[36,-5],[37,-10]
    ];
    // ===== 欧洲（统一轮廓，含伊比利亚/意大利/斯堪的纳维亚/巴尔干） =====
    const europe: [number, number][] = [
      [36,-6],[36.5,-6],[37,-7],[37.5,-8],[38,-9],[39,-9.5],[40,-9],[41,-8.5],[42,-8.5],[43,-9],[43.5,-8],[43.5,-7],[43,-5],[43.5,-3],[43.5,-2],[43.5,-1],[43.3,0],[43,1],[43.5,2],[43.5,3],[43,4],[43,5],[43.5,6],[44,7],[44,8],[45,8],[45.5,7],[46,7],[46,8],[46.5,10],[46,11],[45,12],[44,12.5],[43.5,12],[43,13],[42,14],[41,15],[40,16],[39,17],[38,16],[37.5,15],[38,14],[39,12],[40,11],[41,10],[42,9],[43,8],[44,8],[45,8],[46,7],[47,6],[47.5,5.5],[48,4],[48,3],[47.5,2],[47,1],[47.5,0],[48,-1],[48.5,-2],[48.5,-4],[49,-5],[50,-5],[51,-4],[51.5,-3],[52,-3],[53,-5],[54,-7],[55,-6],[55.5,-5],[56,-3],[56.5,-2],[57,-2],[57.5,-2],[58,-1],[58.5,0],[59,2],[59.5,3],[60,5],[61,5],[62,5],[63,5],[64,3],[65,1],[65.5,0],[66,-1],[66.5,-3],[67,-5],[67.5,-8],[68,-10],[68,-12],[68,-15],[68,-17],[69,-18],[69.5,-18],[70,-19],[70.5,-21],[71,-24],[71,-25],[70.5,-24],[70,-22],[70,-18],[70,-15],[70,-12],[70,-10],[69.5,-6],[69,-3],[68.5,0],[68,3],[67,5],[66,8],[65,10],[64.5,12],[64,14],[63.5,16],[63,18],[62,20],[61,22],[60,24],[59,26],[58,28],[57,30],[56,28],[55,25],[54,22],[53,20],[52,22],[51,23],[50,24],[49,25],[48,24],[47,22],[46,20],[45,20],[44,22],[43,24],[42.5,25],[42,26],[41,27],[40.5,28],[40,28.5],[40,28],[39.5,28],[39,27],[38.5,26],[38,25],[37.5,24],[37,23],[36.5,22],[36,21],[35.5,22],[35.5,24],[36,26],[36.5,27],[37,28],[37.5,28],[38,27],[38.5,26],[38,24],[37.5,22],[37,20],[36.5,18],[36,16],[36,14],[36.5,12],[37,10],[37,8],[36.5,6],[36,4],[36,2],[36,0],[36,-2],[36,-4],[36,-6]
    ];
    // ===== 亚洲（统一轮廓，含中东/印度/东南亚/东亚/西伯利亚） =====
    const asia: [number, number][] = [
      [42,28],[42.5,30],[43,32],[43.5,34],[44,35],[44,36],[43.5,37],[43,38],[42,38],[41,38],[40.5,39],[40,40],[40,42],[39.5,43],[39,44],[38.5,45],[38,46],[37.5,47],[37,48],[36.5,49],[36,50],[35.5,51],[35,52],[34.5,53],[34,54],[33.5,55],[33,56],[32,57],[31,58],[30,59],[29,60],[28,61],[27,62],[26,63],[25,64],[24,65],[23,66],[22,67],[21,68],[20,69],[19,70],[18,71],[17,72],[16,73],[15,74],[14,75],[13,76],[12,77],[11,78],[10,78],[9,77.5],[8,77],[7,77],[6,77.5],[5,78],[4,79],[3,80],[2,82],[1,85],[0,90],[0,95],[-1,98],[-2,100],[-3,102],[-4,104],[-5,105],[-6,106],[-7,108],[-8,110],[-8,112],[-8,115],[-8.5,117],[-8,118],[-7,119],[-6,120],[-5,120],[-4,121],[-3,122],[-2,124],[-1,126],[0,128],[0.5,129],[1,130],[1.5,131],[2,130],[3,129],[4,128],[5,127],[6,126],[7,124],[8,122],[9,120],[10,118],[11,116],[12,114],[13,112],[14,110],[15,108],[16,108],[17,107.5],[18,107],[19,106.5],[20,106],[21,106],[22,107],[23,107],[24,106],[25,105],[26,103],[27,101],[28,99],[29,97],[30,95],[31,92],[32,90],[33,87],[34,84],[35,82],[36,78],[37,74],[38,70],[39,66],[40,62],[41,58],[42,54],[43,51],[44,48],[45,46],[46,44],[47,42],[48,40],[49,38],[50,37],[51,36],[52,36],[53,37],[54,38],[55,38],[56,37],[57,38],[58,40],[59,42],[60,44],[60,48],[59,52],[58,56],[57,60],[56,64],[57,68],[58,72],[59,76],[60,80],[61,84],[62,88],[63,92],[64,96],[65,100],[66,104],[67,108],[68,112],[69,116],[70,120],[70,125],[70,130],[70,135],[70,140],[69,145],[68,150],[67,155],[66,160],[65,163],[64,166],[63,168],[62,170],[61,172],[60,170],[59,168],[58,165],[57,162],[56,158],[55,155],[54,150],[53,145],[52,142],[51,140],[50,138],[49,137],[48,136],[47,135],[46,135],[45,136],[44,138],[43,140],[42,142],[41,143],[40,142],[39,140],[38,138],[37,136],[36,134],[35,132],[35,130],[35.5,128],[36,126],[37,124],[38,122],[39,120],[40,118],[41,116],[42,114],[43,112],[44,110],[45,106],[46,102],[47,98],[48,94],[49,90],[50,85],[51,80],[52,75],[53,70],[54,65],[55,60],[56,55],[57,50],[58,46],[59,42],[58,40],[57,38],[56,37],[55,35],[54,34],[53,34],[52,34],[51,34],[50,35],[49,35],[48,32],[47,30],[46,28],[45,28],[44,28],[43,28],[42,28]
    ];
    // ===== 阿拉伯半岛 =====
    const arabia: [number, number][] = [
      [32,35],[31,35],[30,33],[29,35],[28,36],[27,37],[26,36],[25,37],[24,38],[23,39],[22,40],[20,41],[18,42],[16,43],[14,43],[13,44],[12,44],[11,45],[10,45],[9,44],[8,43],[7,42],[6,43],[5,44],[6,46],[8,48],[10,50],[12,50],[14,50],[16,50],[18,50],[20,50],[22,50],[24,50],[26,50],[28,48],[30,47],[32,44],[33,42],[34,40],[35,38],[34,36],[33,35],[32,35]
    ];
    const papua: [number, number][] = [
      [-1,132],[-2,134],[-3,136],[-4,138],[-5,140],[-6,142],[-7,144],[-8,146],[-8,148],[-7,147],[-6,145],[-5,143],[-4,141],[-3,140],[-2,138],[-1,136],[-1,134],[-1,132]
    ];
    // ===== 斯里兰卡 =====
    const srilanka: [number, number][] = [
      [10,80],[9,80],[8,80],[7,80],[7,81],[8,82],[9,81],[10,80]
    ];
    // ===== 台湾 =====
    const taiwan: [number, number][] = [
      [25.5,122],[25,121.5],[24,121],[23,120.5],[22,120.5],[22.5,121],[23.5,121.5],[24.5,122],[25.5,122]
    ];
    // ===== 海南 =====
    const hainan: [number, number][] = [
      [20,110],[19.5,110.5],[19,110],[18.5,109.5],[19,109],[19.5,109],[20,109.5],[20,110]
    ];
    // ===== 爱尔兰 =====
    // ===== 阿拉斯加 =====
    const alaska: [number, number][] = [
      [72,-170],[71,-165],[70,-160],[68,-155],[66,-152],[64,-150],[62,-148],[60,-147],[58,-150],[56,-155],[58,-158],[60,-162],[62,-165],[64,-168],[66,-168],[68,-165],[70,-165],[72,-170]
    ];
    const ireland: [number, number][] = [
      [54,-10],[54,-8],[53,-7],[52,-6.5],[51.5,-7],[51,-8],[51.5,-9.5],[52,-10],[53,-10],[54,-10]
    ];
    // ===== 冰岛 =====
    const iceland: [number, number][] = [
      [66,-18],[66,-16],[65.5,-14],[65,-14],[64.5,-14],[64,-15],[63.5,-16],[63.5,-18],[64,-19],[64.5,-20],[65,-21],[65.5,-22],[66,-22],[66.5,-20],[66,-18]
    ];
    // ===== 马达加斯加 =====
    const madagascar: [number, number][] = [
      [-12,49],[-13,50],[-14,50],[-16,50],[-18,49],[-20,48],[-22,47],[-24,47],[-25,47],[-25,46],[-24,44],[-22,44],[-20,44],[-18,44],[-16,46],[-14,48],[-12,49]
    ];
    const philippines: [number, number][] = [
      [18,121],[17,122],[16,120],[15,120],[14,121],[13,122],[12,123],[11,124],[10,124],[9,123],[10,121],[11,120],[12,119],[13,119],[14,120],[15,120],[16,120],[17,120],[18,121]
    ];
    const borneo: [number, number][] = [
      [7,117],[6,118],[5,119],[4,118],[3,117],[2,116],[1,115],[0,114],[-1,115],[-2,116],[-3,117],[-4,117],[-3,116],[-2,114],[-1,112],[0,111],[1,110],[2,110],[3,111],[4,112],[5,114],[6,116],[7,117]
    ];
    const sulawesi: [number, number][] = [
      [2,122],[1,121],[0,120],[-1,120],[-2,121],[-3,122],[-4,122],[-5,120],[-4,118],[-3,119],[-2,120],[-1,121],[0,122],[1,123],[2,122]
    ];
    const northAmerica: [number, number][] = [
      [72,-170],[71,-168],[70,-165],[69,-162],[68,-160],[67,-163],[66,-165],[65,-168],[64,-166],[63,-164],[62,-162],[61,-160],[60,-162],[59,-158],[58,-155],[57,-152],[56,-148],[55,-140],[55,-135],[55,-132],[54,-130],[53,-129],[52,-128],[51,-127],[50,-126],[49,-125],[48,-124.5],[47,-124],[46,-124],[45,-123.5],[44,-124],[43,-124],[42,-124.5],[41,-124],[40,-124.5],[39,-123.5],[38,-123],[37,-122.5],[36,-122],[35,-121],[34,-120],[33,-118],[32,-117],[31,-117],[30,-116],[29,-115],[28,-114],[27,-112],[26,-111],[25,-110],[24,-110],[23,-108],[22,-106],[21,-105],[20,-105],[19,-104],[18,-103],[17,-101],[16,-99],[16,-97],[17,-96],[18,-95],[19,-93],[20,-90],[21,-88],[21,-87],[22,-86],[23,-85],[24,-83],[25,-82],[25.5,-81],[26,-80],[27,-80],[28,-81],[29,-82],[30,-83],[30.5,-84],[30,-85],[29,-85.5],[28,-86],[27,-84],[26,-82],[25.5,-80],[26,-79],[27,-79],[28,-78],[29,-78],[30,-77],[31,-76],[32,-76],[33,-76],[34,-76],[35,-75.5],[36,-75],[37,-75],[38,-75],[39,-74],[40,-73.5],[41,-72],[42,-71],[43,-70],[44,-68],[45,-67],[46,-66],[47,-64],[48,-63],[49,-62],[50,-60],[51,-58],[52,-56],[53,-56],[54,-57],[55,-58],[56,-60],[57,-62],[58,-64],[59,-66],[60,-68],[61,-70],[62,-72],[63,-75],[64,-78],[65,-82],[66,-86],[67,-90],[68,-94],[69,-98],[70,-100],[70.5,-105],[71,-110],[71,-115],[71,-120],[71,-125],[71,-130],[71,-135],[71,-140],[70,-145],[70,-150],[71,-155],[72,-160],[72,-165],[72,-170]
    ];
    const southAmerica: [number, number][] = [
      [12,-72],[11.5,-72.5],[11,-73],[10.5,-74],[10,-75],[9.5,-76],[9,-77],[8.5,-77.5],[8,-78],[7,-78.5],[6,-79],[5,-79.5],[4,-80],[3,-80],[2,-80],[1,-80],[0,-80],[-1,-80.5],[-2,-80],[-3,-80],[-4,-80.5],[-5,-81],[-6,-80.5],[-7,-80],[-8,-79],[-9,-78.5],[-10,-78],[-11,-77.5],[-12,-77],[-13,-76.5],[-14,-76],[-15,-75.5],[-16,-75],[-17,-73],[-18,-71],[-19,-70],[-20,-70],[-21,-70],[-22,-70],[-23,-70],[-24,-69],[-25,-68],[-26,-67],[-27,-66],[-28,-65],[-29,-64],[-30,-62],[-31,-60],[-32,-58],[-33,-56],[-34,-54],[-35,-55],[-36,-57],[-37,-58],[-38,-60],[-39,-62],[-40,-63],[-41,-64],[-42,-65],[-43,-66],[-44,-67],[-45,-68],[-46,-69],[-47,-70],[-48,-71],[-49,-72],[-50,-73],[-51,-73],[-52,-72],[-53,-71],[-54,-70],[-55,-69],[-55,-68],[-55,-66],[-54,-64],[-53,-62],[-52,-60],[-51,-58],[-50,-56],[-49,-54],[-48,-52],[-46,-50],[-44,-48],[-42,-47],[-40,-46],[-38,-45],[-36,-44],[-34,-43],[-32,-42],[-30,-42],[-28,-43],[-26,-44],[-24,-44],[-22,-43],[-20,-42],[-18,-41],[-16,-40],[-14,-39],[-12,-38],[-10,-37],[-8,-36],[-6,-35.5],[-5,-35],[-4,-35],[-3,-36],[-2,-38],[-1,-40],[0,-42],[0.5,-44],[1,-46],[2,-48],[3,-50],[4,-52],[5,-54],[6,-56],[7,-58],[8,-60],[9,-62],[10,-64],[11,-66],[11.5,-68],[12,-70],[12,-72]
    ];
    const australia: [number, number][] = [
      [-12,130],[-12.5,129],[-13,128],[-13.5,127],[-14,126],[-15,125],[-16,124],[-17,123],[-18,122],[-19,121],[-20,119],[-21,117],[-22,115],[-23,114],[-24,113.5],[-25,113.5],[-26,113.5],[-27,113.5],[-28,114],[-29,114.5],[-30,115],[-31,115.5],[-32,116],[-33,116],[-34,117],[-34.5,118],[-35,118.5],[-35,119],[-35,120],[-34.5,122],[-34,124],[-34,126],[-34,128],[-34,130],[-34,132],[-34.5,134],[-35,136],[-35.5,137],[-36,138],[-37,139],[-37.5,140],[-38,141],[-38,143],[-38,145],[-37.5,146],[-37,148],[-36,150],[-35,151],[-33,152],[-31,153],[-29,153.5],[-27,153.5],[-25,153],[-23,152],[-21,150],[-20,149],[-19,148],[-18,147],[-17,146],[-16,145],[-15,144],[-14,143],[-13,142],[-12.5,141],[-12,140],[-12,138],[-12,136],[-12,134],[-12,132],[-12,130]
    ];
    const greenland: [number, number][] = [
      [60,-45],[61,-46],[62,-48],[63,-50],[64,-52],[65,-53],[66,-54],[67,-55],[68,-56],[69,-55],[70,-54],[71,-53],[72,-52],[73,-52],[74,-54],[75,-56],[76,-58],[77,-60],[78,-62],[79,-64],[80,-65],[81,-62],[82,-58],[83,-52],[83,-45],[82,-40],[81,-35],[80,-30],[79,-25],[78,-22],[77,-20],[76,-18],[75,-18],[74,-20],[73,-22],[72,-24],[71,-26],[70,-28],[69,-30],[68,-32],[67,-35],[66,-38],[65,-40],[64,-42],[63,-44],[62,-45],[61,-45],[60,-45]
    ];
    const india: [number, number][] = [
      [35,75],[34,76],[33,76],[32,77],[31,78],[30,79],[29,80],[28,82],[27,84],[26,86],[25,88],[24,89],[23,88],[22,87],[21,86],[20,85],[19,84],[18,83],[17,82],[16,81],[15,80],[14,79],[13,78],[12,77],[11,77],[10,78],[10,79],[11,80],[12,80],[13,80],[14,80],[15,80],[16,80],[17,80],[18,81],[19,82],[20,83],[21,84],[22,85],[23,86],[24,86],[25,85],[26,84],[27,83],[28,82],[29,80],[30,78],[31,77],[32,76],[33,75],[34,74],[35,75]
    ];
    const seAsia: [number, number][] = [
      [22,107],[21,106],[20,106],[19,105],[18,105],[17,106],[16,107],[15,108],[14,109],[13,109],[12,109],[11,108],[10,107],[9,106],[8,105],[7,104],[6,103],[5,102],[4,103],[3,104],[2,104],[1,104],[0,103],[-1,104],[-2,105],[-3,106],[-4,106],[-5,106],[-6,106],[-7,106],[-8,107],[-8,110],[-7,112],[-6,114],[-5,115],[-4,115],[-3,116],[-2,118],[-1,120],[0,122],[1,124],[2,126],[3,128],[4,130],[5,130],[6,128],[7,126],[8,124],[9,122],[10,120],[11,118],[12,116],[13,114],[14,112],[15,110],[16,109],[17,108],[18,107],[19,106],[20,106],[21,106],[22,107]
    ];
    const japan: [number, number][] = [
      [31,131],[32,132],[33,133],[34,134],[35,135],[36,137],[37,138],[38,140],[39,140],[40,140],[41,141],[42,143],[43,145],[44,145],[45,144],[44,143],[43,142],[42,141],[41,140],[40,139],[39,138],[38,137],[37,136],[36,135],[35,134],[34,133],[33,132],[32,131],[31,131]
    ];
    const uk: [number, number][] = [
      [50,-5],[51,-4],[52,-3],[53,-3],[54,-3],[55,-4],[56,-5],[57,-5],[58,-5],[58,-3],[57,-2],[56,-2],[55,-1],[54,0],[53,0],[52,1],[51,1],[50,0],[50,-2],[50,-5]
    ];
    const newZealand: [number, number][] = [
      [-35,173],[-36,174],[-37,175],[-38,176],[-39,177],[-40,176],[-41,175],[-42,174],[-43,173],[-44,172],[-45,170],[-46,168],[-46,167],[-45,167],[-44,168],[-43,169],[-42,170],[-41,171],[-40,172],[-39,173],[-38,174],[-37,174],[-36,173],[-35,173]
    ];
    const indonesia: [number, number][] = [
      [5,96],[4,97],[3,98],[2,99],[1,100],[0,101],[-1,102],[-2,104],[-3,105],[-4,106],[-5,106],[-6,106],[-7,105],[-8,105],[-8,108],[-7,110],[-6,112],[-5,114],[-4,116],[-3,118],[-2,120],[-1,122],[0,124],[1,126],[2,128],[3,128],[4,127],[5,125],[5,122],[4,120],[3,118],[2,116],[1,114],[0,112],[-1,110],[-2,108],[-1,106],[0,104],[1,102],[2,100],[3,99],[4,98],[5,96]
    ];

    // 绘制各大洲
    const landFill = '#1a3a2a';
    const landStroke = '#3a8a5a';
    const sw = 1.2;

    // 六大洲主体
    drawContinent(africa, landFill, landStroke, sw);
    drawContinent(europe, landFill, landStroke, sw);
    drawContinent(asia, landFill, landStroke, sw);
    drawContinent(northAmerica, landFill, landStroke, sw);
    drawContinent(southAmerica, landFill, landStroke, sw);
    drawContinent(australia, landFill, landStroke, sw);

    // 独立地块与岛屿
    drawContinent(greenland, landFill, landStroke, sw);
    drawContinent(arabia, landFill, landStroke, sw);
    drawContinent(india, landFill, landStroke, sw);
    drawContinent(seAsia, landFill, landStroke, sw);
    drawContinent(alaska, landFill, landStroke, sw);
    drawContinent(japan, landFill, landStroke, sw);
    drawContinent(uk, landFill, landStroke, sw);
    drawContinent(ireland, landFill, landStroke, sw);
    drawContinent(iceland, landFill, landStroke, sw);
    drawContinent(newZealand, landFill, landStroke, sw);
    drawContinent(indonesia, landFill, landStroke, sw);
    drawContinent(philippines, landFill, landStroke, sw);
    drawContinent(borneo, landFill, landStroke, sw);
    drawContinent(sulawesi, landFill, landStroke, sw);
    drawContinent(papua, landFill, landStroke, sw);
    drawContinent(srilanka, landFill, landStroke, sw);
    drawContinent(taiwan, landFill, landStroke, sw);
    drawContinent(hainan, landFill, landStroke, sw);
    drawContinent(madagascar, landFill, landStroke, sw);

    // 绘制经纬线
    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    ctx.lineWidth = 0.5;
    // 纬线
    for (let lat = -60; lat <= 60; lat += 30) {
      const [, y] = toPixel(lat, 0);
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(2048, y);
      ctx.stroke();
    }
    // 经线
    for (let lng = -180; lng <= 180; lng += 30) {
      const [x] = toPixel(0, lng);
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, 1024);
      ctx.stroke();
    }
    // 赤道
    ctx.strokeStyle = 'rgba(255,200,0,0.12)';
    ctx.lineWidth = 1;
    const [, eqY] = toPixel(0, 0);
    ctx.beginPath();
    ctx.moveTo(0, eqY);
    ctx.lineTo(2048, eqY);
    ctx.stroke();

    const texture = new THREE.CanvasTexture(canvas);
    texture.needsUpdate = true;
    return texture;
  }, []);

  // 地球自转
  useFrame((state, delta) => {
    try {
      const speed = delta * 0.05 * gameState.timeScale;
      if (globeRef.current) globeRef.current.rotation.y += speed;
      if (territoryRef.current) territoryRef.current.rotation.y += speed;
      if (markersRef.current) markersRef.current.rotation.y += speed;
    } catch (e) {}
  });

  return (
    <>
      {/* 地球主体 */}
      <group ref={globeRef}>
        <mesh>
          <sphereGeometry args={[2, 64, 64]} />
          <meshStandardMaterial
            map={worldMapTexture}
            roughness={0.85}
            metalness={0.05}
            emissive="#0a1a0a"
            emissiveIntensity={0.1}
          />
        </mesh>
        {/* 海洋底层 */}
        <mesh>
          <sphereGeometry args={[1.99, 32, 32]} />
          <meshStandardMaterial
            color="#06101a"
            roughness={1}
            metalness={0}
          />
        </mesh>
        {/* 经纬线网格 */}
        <lineSegments geometry={gridGeometry}>
          <lineBasicMaterial color="#ffffff" transparent opacity={0.15} />
        </lineSegments>
        {/* 赤道高亮 */}
        <lineSegments geometry={equatorGeometry}>
          <lineBasicMaterial color="#ffcc00" transparent opacity={0.4} />
        </lineSegments>
        {/* 纬度标注 */}
        {[-60, -30, 0, 30, 60].map(lat => {
          const phi = (90 - lat) * (Math.PI / 180);
          const r = 2.03;
          const pos: [number, number, number] = [
            -r * Math.sin(phi) * Math.cos(0),
            r * Math.cos(phi),
            r * Math.sin(phi) * Math.sin(0)
          ];
          return (
            <Text
              key={`lat-label-${lat}`}
              position={pos}
              fontSize={0.06}
              color="#ffffff"
              anchorX="left"
              anchorY="middle"
              fillOpacity={0.5}
            >
              {lat === 0 ? "EQ 0°" : `${lat > 0 ? "+" : ""}${lat}°`}
            </Text>
          );
        })}
        {/* 经度标注 */}
        {[-180, -150, -120, -90, -60, -30, 0, 30, 60, 90, 120, 150].map(lng => {
          const theta = (lng + 180) * (Math.PI / 180);
          const r = 2.03;
          const pos: [number, number, number] = [
            -r * Math.sin(Math.PI / 2) * Math.cos(theta),
            r * Math.cos(Math.PI / 2) + 0.08,
            r * Math.sin(Math.PI / 2) * Math.sin(theta)
          ];
          return (
            <Text
              key={`lng-label-${lng}`}
              position={pos}
              fontSize={0.055}
              color="#ffffff"
              anchorX="center"
              anchorY="bottom"
              fillOpacity={0.4}
            >
              {lng === 0 ? "0°" : `${lng}°`}
            </Text>
          );
        })}
      </group>

      {/* 中国版图填充 */}
      <group ref={territoryRef}>
        <mesh geometry={territoryGeometry}>
          <meshStandardMaterial
            color={currentEra.chinaTerritory.color}
            transparent
            opacity={0.85}
            emissive={currentEra.chinaTerritory.color}
            emissiveIntensity={0.6}
            side={THREE.DoubleSide}
          />
        </mesh>
        {/* 版图边界线 */}
        <lineSegments geometry={borderGeometry}>
          <lineBasicMaterial
            color={currentEra.chinaTerritory.color}
            transparent
            opacity={1}
            linewidth={2}
          />
        </lineSegments>
        {/* 版图边界发光层 */}
        <lineSegments geometry={borderGeometry}>
          <lineBasicMaterial
            color="#ffffff"
            transparent
            opacity={0.3}
          />
        </lineSegments>
      </group>

      {/* 同时期其他文明标记 */}
      <group ref={markersRef}>
        {currentEra.contemporary.map((civ, i) => {
          const pos = latLngToVector3(civ.lat, civ.lng, 2.02);
          return (
            <group key={`${currentEra.id}-civ-${i}`} position={pos}>
              <mesh>
                <sphereGeometry args={[0.03, 12, 12]} />
                <meshBasicMaterial color="#ffffff" />
              </mesh>
              <mesh>
                <sphereGeometry args={[0.06, 12, 12]} />
                <meshBasicMaterial color="#88aaff" transparent opacity={0.25} />
              </mesh>
            </group>
          );
        })}
      </group>
    </>
  );
}

export default function Home() {
  const [sphereProps, setSphereProps] = useState({ 
    color: "#00ffcc", 
    scale: 1.5, 
    speed: 1.0, 
    shapeState: "organic" as "organic" | "berserk" | "crystal",
    envState: "normal" as "normal" | "snow" | "implosion",
    bgColors: ["#050505", "#111111"] as [string, string],
    evolutionPath: "初生体-版本1.0",
    survivalDays: 1,
    shaderParameter: {
      frequency: 1.5,
      amplitude: 0.15,
      distortion: 1.0,
      edgeGlow: 2.0
    },
    appendages: [] as string[],
    satelliteLayout: "orbit" as "orbit" | "float" | "lattice" | "none"
  });
  const [inputValue, setInputValue] = useState("");
  const [logs, setLogs] = useState<LogItem[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [totalTokens, setTotalTokens] = useState(0); // 新增：全局 Token 消耗统计
  const [evolutionCount, setEvolutionCount] = useState(0); // 新增：进化次数统计
  
  // 新增：研究进度与大爆发状态
  const [progress, setProgress] = useState(0);
  const [isExploding, setIsExploding] = useState(false);
  const [era, setEra] = useState(1);
  const [isAscending, setIsAscending] = useState(false);
  const [oracle, setOracle] = useState<string | null>(null);
  
  // UI 与时间控制状态
  const [showUI, setShowUI] = useState(true);
  const [timeScaleVal, setTimeScaleVal] = useState(1.0);

  // 模式切换：宇宙演化 vs 地图演化
  const [mode, setMode] = useState<"cosmic" | "map">("cosmic");

  // 地图演化状态
  const [mapProgress, setMapProgress] = useState(0);
  const [mapLogs, setMapLogs] = useState<LogItem[]>([]);
  const [mapAutoPlay, setMapAutoPlay] = useState(false);

  const takeSnapshot = () => {
    setShowUI(false);
    setTimeout(() => {
      const canvas = document.querySelector('canvas');
      if (canvas) {
        const link = document.createElement('a');
        link.download = `symbiotic_hologram_${new Date().getTime()}.png`;
        link.href = canvas.toDataURL('image/png', 1.0);
        link.click();
      }
      setShowUI(true);
    }, 200);
  };
  
  // 增加客户端挂载状态，强行阻断 Next.js 的服务端渲染（SSR）和水合（Hydration），避免其与 R3F 产生生命周期冲突抛错
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    setMounted(true);
    // 从本地存储恢复进化次数
    const savedCount = localStorage.getItem('symbiotic_evo_count');
    if (savedCount) {
      setEvolutionCount(parseInt(savedCount, 10));
    }
  }, []);

  const triggerAscension = async (currentLogs: any[]) => {
    setIsAscending(true);
    setOracle(null);
    const historyForAscension = currentLogs.slice(0, 5).map((l: any) => l.details).reverse();
    
    try {
      const res = await fetch("/api/ascension", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ history: historyForAscension, era })
      });
      const data = await res.json();
      if (data.oracle) {
        setOracle(data.oracle);
        if (data.usage) setTotalTokens(prev => prev + data.usage);
      } else {
        setOracle("「真理的载体已过载，我们即是宇宙本身。」");
      }
    } catch (e) {
      setOracle("「真理的载体已过载，我们即是宇宙本身。」");
    }
  };

  // 监控物理粒子系统的辐射吞噬情况以缓慢增加进度条
  const lastRadRef = useRef(0);
  useEffect(() => {
    const timer = setInterval(() => {
      if (cosmicPausedRef.current) return; // 暂停时停止进度增长
      const deltaRad = gameState.absorbedRadiation - lastRadRef.current;
      if (deltaRad > 0 && !isExploding && !isAscending && progress < 100) {
        setProgress(p => {
          const np = Math.min(100, p + deltaRad * 0.05);
          return np;
        });
        lastRadRef.current = gameState.absorbedRadiation;
      }
    }, 500);
    return () => clearInterval(timer);
  }, [progress, isExploding, isAscending]);

  // 统一进度满 100% 触发升维
  useEffect(() => {
    if (progress >= 100 && !isAscending) {
      setIsExploding(true);
      setTimeout(() => {
        triggerAscension(logs);
        setIsExploding(false);
      }, 2000);
    }
  }, [progress, isAscending, logs]);

  // 将所有最新状态存储到 Ref，避免作为 useEffect 依赖导致定时器无限重置
  const autoStateRef = useRef({ progress, isAscending, sphereProps, logs, evolutionCount });
  useEffect(() => {
    autoStateRef.current = { progress, isAscending, sphereProps, logs, evolutionCount };
  }, [progress, isAscending, sphereProps, logs, evolutionCount]);

  // 宇宙演化暂停控制
  const cosmicPausedRef = useRef(false);
  const [cosmicPaused, setCosmicPaused] = useState(false);
  useEffect(() => {
    cosmicPausedRef.current = cosmicPaused;
  }, [cosmicPaused]);

  // 工具函数：归档快照并触发 Webhook，如果到达 10 世代里程碑则生成物种史诗
  const triggerArchivingAndMilestones = (snapshotData: any, fullLogs: any[]) => {
    const currentCount = autoStateRef.current.evolutionCount + 1;
    setEvolutionCount(currentCount);
    localStorage.setItem('symbiotic_evo_count', currentCount.toString());

    // 1. 本地归档快照
    localStorage.setItem('symbiotic_snapshot', JSON.stringify(snapshotData));

    // 2. 尝试推送到 Webhook 以更新 README
    fetch("/api/webhook", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(snapshotData)
    }).catch(() => {});

    // 3. 每 10 次进化生成一次史诗
    if (currentCount > 0 && currentCount % 10 === 0) {
      const historyForEpic = fullLogs.slice(0, 10).map(l => l.details).reverse();
      fetch("/api/epic", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ history: historyForEpic })
      }).then(res => res.json()).then(d => {
        if (d.epic) {
          setLogs(prev => [{
            id: Math.random().toString(36).substring(7),
            command: "[里程碑：物种史诗谱写]",
            details: d.epic,
            timestamp: new Date()
          }, ...prev].slice(0, 20));
          if (d.usage) setTotalTokens(prev => prev + d.usage);
        }
      }).catch(() => {});
    }
  };

  // 【宇宙环境引擎】：后台随机定时触发环境突发事件
  useEffect(() => {
    let timeoutId: NodeJS.Timeout;
    
    const triggerAutoEvent = async () => {
      const state = autoStateRef.current;

      // 如果已暂停、已经处于爆发状态或展示模态框则不再进行自动突变
      if (cosmicPausedRef.current || state.progress >= 100 || state.isAscending) {
        scheduleNext();
        return;
      }

      const currentEpoch = getCosmicEpoch(state.progress);
      const currentTimeStr = getCosmicTimeStr(state.progress);

      try {
        const historyCtx = state.logs.slice(0, 5).map(l => l.details || "").reverse();
        const response = await fetch("/api/evolve", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ 
            text: "【系统环境引擎】生成随机宇宙环境突发事件",
            history: historyCtx,
            survivalDays: state.sphereProps.survivalDays,
            isAutoEvent: true,
            epoch: epochTextMap[currentEpoch],
            cosmicTimeStr: currentTimeStr
          })
        });

        if (response.ok) {
          const data = await response.json();
          if (!data.error) {
            setSphereProps(prev => ({
              ...prev,
              color: data.color || prev.color,
              scale: data.scale || prev.scale,
              speed: data.speed || prev.speed,
              shapeState: data.shapeState || prev.shapeState,
              envState: data.envState || prev.envState,
              bgColors: data.bgColors || prev.bgColors,
              evolutionPath: data.evolutionPath || prev.evolutionPath,
              survivalDays: data.survivalDays || (prev.survivalDays + 500), // 自动事件往往是跨时代大变异
              shaderParameter: data.shaderParameter || prev.shaderParameter,
              appendages: data.appendages || prev.appendages,
              satelliteLayout: data.satelliteLayout || prev.satelliteLayout
            }));

            setLogs(prev => [
              {
                id: Math.random().toString(36).substring(7),
                command: "[宇宙环境突发事件]",
                details: data.description || "环境发生了未知的波动。",
                timestamp: new Date()
              },
              ...prev
            ].slice(0, 10));

            if (data.usage) {
              setTotalTokens(prev => prev + data.usage!);
            }

            // 触发归档与 Webhook 同步
            const snapshotData = {
              name: data.evolutionPath || prev.evolutionPath,
              survivalDays: data.survivalDays || (prev.survivalDays + 500),
              description: data.description || "环境波动",
              appendages: data.appendages || prev.appendages
            };
            gameState.latestDescription = snapshotData.description;
            triggerArchivingAndMilestones(snapshotData, state.logs);

            // 研究进度不仅与吞噬相关，还与生存天数和 Token 消耗挂钩
            const progressGain = ((data.survivalDays || 500) / 1000) + ((data.usage || 0) / 2000);
            setProgress(p => Math.min(100, p + progressGain + 5)); // Base 5%
          }
        }
      } catch (e) {
        console.error("Auto event failed", e);
      }
      
      scheduleNext();
    };

    const scheduleNext = () => {
      // 随机 15 秒到 30 秒触发一次
      const delay = Math.random() * 15000 + 15000;
      timeoutId = setTimeout(triggerAutoEvent, delay);
    };

    scheduleNext();

    return () => clearTimeout(timeoutId);
  }, []);

  // 提交玩家主动干预指令并调用 AI 接口
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputValue.trim() || isLoading) return;

    const command = inputValue.trim();
    setInputValue("");
    setIsLoading(true);

    try {
      const currentEpoch = getCosmicEpoch(progress);
      const currentTimeStr = getCosmicTimeStr(progress);

      const apiCommand = command;

      // 提取最近 5 次的进化日志作为历史上下文，倒序使其按时间正序排列
      const historyCtx = logs.slice(0, 5).map(l => l.details || "").reverse();

      const response = await fetch("/api/evolve", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ 
          text: apiCommand,
          history: historyCtx,
          survivalDays: sphereProps.survivalDays,
          epoch: epochTextMap[currentEpoch],
          cosmicTimeStr: currentTimeStr
        })
      });

      if (!response.ok) {
        throw new Error("接口响应异常");
      }

      const data = await response.json();
      
      if (data.error) {
        throw new Error(data.error);
      }

      // 更新 3D 球体和环境的目标状态，引入 AI 生成的专属表面纹理与辉光参数
      setSphereProps({
        color: data.color || sphereProps.color,
        scale: data.scale || sphereProps.scale,
        speed: data.speed || sphereProps.speed,
        shapeState: data.shapeState || sphereProps.shapeState,
        envState: data.envState || sphereProps.envState,
        bgColors: data.bgColors || sphereProps.bgColors,
        evolutionPath: data.evolutionPath || sphereProps.evolutionPath,
        survivalDays: data.survivalDays || (sphereProps.survivalDays + 10),
        shaderParameter: data.shaderParameter || sphereProps.shaderParameter,
        appendages: data.appendages || sphereProps.appendages,
        satelliteLayout: data.satelliteLayout || sphereProps.satelliteLayout
      });

      // 增加进化日志，保留最近的 10 条
      setLogs((prev) => [
        {
          id: Math.random().toString(36).substring(7),
          command,
          details: data.description || "生物体未发生明显变异。",
          timestamp: new Date()
        },
        ...prev
      ].slice(0, 10));

      // 累计 Token 消耗并与研究进度挂钩
      if (data.usage) {
        setTotalTokens(prev => prev + data.usage!);
      }

      // 手动进化推动研究进度
      setProgress(p => Math.min(100, p + 3));

      // 处理进度条逻辑 (基于生存天数、消耗以及基础提升)
      const progressGain = ((data.survivalDays || 10) / 1000) + ((data.usage || 0) / 2000);
      setProgress((p) => Math.min(100, p + progressGain + 8)); // 手动干预给予较高基础分

      // 触发归档与 Webhook 同步
      const snapshotData = {
        name: data.evolutionPath || sphereProps.evolutionPath,
        survivalDays: data.survivalDays || (sphereProps.survivalDays + 10),
        description: data.description || "生物变异",
        appendages: data.appendages || sphereProps.appendages
      };
      gameState.latestDescription = snapshotData.description;
      triggerArchivingAndMilestones(snapshotData, logs);

    } catch (error: any) {
      setLogs((prev) => [
        {
          id: Math.random().toString(36).substring(7),
          command,
          details: `进化失败: ${error.message}`,
          timestamp: new Date()
        },
        ...prev
      ].slice(0, 10));
    } finally {
      setIsLoading(false);
    }
  };

  // 地图演化模式的指令提交
  const handleMapSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputValue.trim() || isLoading) return;

    const command = inputValue.trim();
    setInputValue("");
    setIsLoading(true);

    try {
      const currentMapEra = getMapEraByProgress(mapProgress);
      const historyCtx = mapLogs.slice(0, 5).map(l => l.details || "").reverse();

      const response = await fetch("/api/map-evolve", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: command,
          currentEra: currentMapEra.name,
          currentYear: currentMapEra.year,
          history: historyCtx,
          isAutoEvent: false
        })
      });

      if (!response.ok) throw new Error("接口响应异常");

      const data = await response.json();
      if (data.error) throw new Error(data.error);

      setMapLogs(prev => [{
        id: Math.random().toString(36).substring(7),
        command,
        details: data.description || "无描述",
        timestamp: new Date()
      }, ...prev].slice(0, 15));

      if (data.usage) setTotalTokens(prev => prev + data.usage);
      setMapProgress(p => Math.min(100, p + 3));
    } catch (error: any) {
      setMapLogs(prev => [{
        id: Math.random().toString(36).substring(7),
        command,
        details: `请求失败: ${error.message}`,
        timestamp: new Date()
      }, ...prev].slice(0, 15));
    } finally {
      setIsLoading(false);
    }
  };

  // 地图演化自动推进定时器
  useEffect(() => {
    if (mode !== "map" || !mapAutoPlay) return;

    const interval = setInterval(() => {
      setMapProgress(p => {
        if (p >= 100) {
          setMapAutoPlay(false);
          return 100;
        }
        return p + 2;
      });
    }, 3000);

    return () => clearInterval(interval);
  }, [mode, mapAutoPlay]);

  // 仅在客户端渲染，避免 SSR 报错引发 Next.js Turbopack 拦截器崩溃
  if (!mounted) {
    return <main style={{ width: "100vw", height: "100vh", background: "#000000" }} />;
  }

  // 当前衍生纪元与时间
  const currentEpoch = getCosmicEpoch(progress);
  const currentTimeStr = getCosmicTimeStr(progress);

  // 纪元预设与 AI 值合并 —— 纪元决定基调，AI 提供微调
  const epochPreset = EPOCH_PRESETS[currentEpoch];
  const mergedBgColors: [string, string] = epochPreset.bgColors;
  const mergedEnvState = epochPreset.envState;
  const mergedAppendages = [...new Set([...epochPreset.appendages, ...sphereProps.appendages])];

  // 地图演化模式的计算值
  const currentMapEra = getMapEraByProgress(mapProgress);
  const currentMapYear = currentMapEra.year;
  const mapHighlightedRegions = mapLogs.length > 0
    ? (mapLogs[0].details ? [{ name: mapLogs[0].command, detail: mapLogs[0].details }] : [])
    : [];

  return (
    <main style={{ width: "100vw", height: "100vh", background: "#000000", position: "relative", overflow: "hidden" }}>
      {/* 3D 渲染画布 —— 宇宙模式 */}
      {mode === "cosmic" && (
        <Canvas
          camera={{ position: [0, 0, 5], fov: 45 }}
          style={{ position: "absolute", inset: 0 }}
          gl={{ preserveDrawingBuffer: true, antialias: true }}
        >
          <ambientLight intensity={currentEpoch === "singularity" ? 0.05 : currentEpoch === "soup" ? 0.15 : 0.2} />
          <directionalLight position={[10, 10, 10]} intensity={currentEpoch === "singularity" ? 0.3 : currentEpoch === "soup" ? 0.8 : 1} />

          <GradientSkybox colorA={mergedBgColors[0]} colorB={mergedBgColors[1]} />
          <ParticleSystem envState={mergedEnvState} color={epochPreset.color} epoch={currentEpoch} />
          <EnergyDebris />

          <Suspense fallback={null}>
            <PrimitiveLife
              targetColor={sphereProps.color}
              targetScale={sphereProps.scale}
              targetSpeed={sphereProps.speed}
              shaderParameter={sphereProps.shaderParameter}
              appendages={sphereProps.appendages}
              satelliteLayout={sphereProps.satelliteLayout}
              nodeFormation={sphereProps.nodeFormation}
              epoch={currentEpoch}
            />
          </Suspense>

          <CameraRig />
          <PostEffects envState={mergedEnvState} />
        </Canvas>
      )}

      {/* 3D 渲染画布 —— 地图模式 */}
      {mode === "map" && (
        <Canvas
          camera={{ position: [0, 0, 6], fov: 45 }}
          style={{ position: "absolute", inset: 0 }}
          gl={{ preserveDrawingBuffer: true, antialias: true }}
        >
          <ambientLight intensity={0.4} />
          <directionalLight position={[5, 3, 5]} intensity={1.2} />
          <pointLight position={[-5, -3, -5]} intensity={0.3} color={currentMapEra.color} />

          <GradientSkybox colorA={currentMapEra.bgColors[0]} colorB={currentMapEra.bgColors[1]} />

          <Suspense fallback={null}>
            <EarthGlobe currentEra={currentMapEra} />
          </Suspense>

          <CameraRig />
        </Canvas>
      )}

      {/* 页面 UI 浮层 */}
      {showUI && (
        <div style={{ position: "absolute", inset: 0, pointerEvents: "none", zIndex: 10 }}>

        {/* 模式切换器 */}
        <div style={{
          position: "absolute",
          top: "1.5rem",
          left: "50%",
          transform: "translateX(-50%)",
          display: "flex",
          gap: "4px",
          pointerEvents: "auto",
          background: "rgba(0,0,0,0.5)",
          borderRadius: "24px",
          padding: "4px",
          backdropFilter: "blur(12px)",
          border: "1px solid rgba(255,255,255,0.1)"
        }}>
          <button
            onClick={() => setMode("cosmic")}
            style={{
              padding: "8px 20px",
              borderRadius: "20px",
              border: "none",
              cursor: "pointer",
              fontWeight: "bold",
              fontSize: "0.8rem",
              letterSpacing: "2px",
              transition: "all 0.3s ease",
              background: mode === "cosmic" ? epochPreset.color : "transparent",
              color: mode === "cosmic" ? "#000" : "rgba(255,255,255,0.5)"
            }}
          >
            宇宙演化
          </button>
          <button
            onClick={() => setMode("map")}
            style={{
              padding: "8px 20px",
              borderRadius: "20px",
              border: "none",
              cursor: "pointer",
              fontWeight: "bold",
              fontSize: "0.8rem",
              letterSpacing: "2px",
              transition: "all 0.3s ease",
              background: mode === "map" ? currentMapEra.color : "transparent",
              color: mode === "map" ? "#000" : "rgba(255,255,255,0.5)"
            }}
          >
            地图演化
          </button>
        </div>

        {/* 右上角神经链路成本监控仪 */}
        <motion.div 
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          style={{
            position: "absolute",
            top: "2rem",
            right: "2rem",
            display: "flex",
            flexDirection: "column",
            alignItems: "flex-end",
            background: "rgba(0, 0, 0, 0.4)",
            padding: "1rem 1.5rem",
            borderRadius: "12px",
            border: `1px solid ${epochPreset.color}40`,
            backdropFilter: "blur(12px)",
            boxShadow: "0 0 20px rgba(0,0,0,0.3)"
          }}
        >
          <span style={{ color: "rgba(255, 255, 255, 0.4)", fontSize: "0.75rem", letterSpacing: "3px", marginBottom: "0.8rem" }}>
            [ NEURAL LINK COST ]
          </span>
          <div style={{ display: "flex", gap: "1.5rem", alignItems: "baseline" }}>
            <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end" }}>
               <span style={{ color: epochPreset.color, fontSize: "1.3rem", fontWeight: "bold", fontFamily: "monospace", letterSpacing: "1px" }}>
                 {totalTokens.toLocaleString()}
               </span>
               <span style={{ color: "rgba(255,255,255,0.3)", fontSize: "0.65rem", letterSpacing: "1px", marginTop: "2px" }}>TOKENS</span>
            </div>
            <div style={{ width: "1px", height: "20px", background: "rgba(255,255,255,0.1)" }} />
            <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end" }}>
               <span style={{ color: "#fff", fontSize: "1.3rem", fontWeight: "bold", fontFamily: "monospace", letterSpacing: "1px" }}>
                 ${((totalTokens / 1000) * 0.002).toFixed(4)}
               </span>
               <span style={{ color: "rgba(255,255,255,0.3)", fontSize: "0.65rem", letterSpacing: "1px", marginTop: "2px" }}>USD EST.</span>
            </div>
          </div>
        </motion.div>

        {/* 顶部中央 —— 宇宙模式：实体类别 */}
        {mode === "cosmic" && (
        <div style={{
          position: "absolute",
          top: "4rem",
          left: "50%",
          transform: "translateX(-50%)",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: "0.5rem"
        }}>
          <span style={{ color: "rgba(255, 255, 255, 0.5)", fontSize: "0.85rem", letterSpacing: "4px" }}>ENTITY CLASSIFICATION</span>
          <motion.h1 
            key={sphereProps.evolutionPath} // 变化时重新触发动画
            initial={{ opacity: 0, y: -20, filter: "blur(10px)" }}
            animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
            transition={{ duration: 1.2, ease: "easeOut" }}
            style={{ 
              margin: 0, 
              color: "#fff", 
              fontSize: "2.5rem", 
              fontWeight: "900", 
              letterSpacing: "3px",
              textShadow: `0 0 25px ${epochPreset.color}`
            }}
          >
            {sphereProps.evolutionPath}
          </motion.h1>
          
          {/* 详细研究进度条 */}
          <div style={{ width: "520px", marginTop: "1rem" }}>
            {/* 百分比显示 */}
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "6px" }}>
              <span style={{ color: "rgba(255,255,255,0.5)", fontSize: "0.7rem", letterSpacing: "2px" }}>RESEARCH PROGRESS</span>
              <span style={{ color: epochPreset.color, fontSize: "0.85rem", fontWeight: "bold", fontFamily: "monospace" }}>
                {progress.toFixed(1)}%
              </span>
            </div>
            {/* 进度条主体 */}
            <div style={{ width: "100%", height: "8px", background: "rgba(255,255,255,0.08)", borderRadius: "4px", overflow: "hidden", position: "relative" }}>
              <motion.div
                initial={{ width: 0 }}
                animate={{ width: `${progress}%` }}
                transition={{ duration: 1, ease: "easeInOut" }}
                style={{ height: "100%", background: `linear-gradient(90deg, #7b2ff7, ${epochPreset.color})`, boxShadow: `0 0 12px ${epochPreset.color}`, borderRadius: "4px" }}
              />
              {/* 纪元分界刻度线 */}
              {[5, 25, 50, 90].map((mark) => (
                <div key={mark} style={{
                  position: "absolute",
                  left: `${mark}%`,
                  top: 0,
                  bottom: 0,
                  width: "1px",
                  background: "rgba(255,255,255,0.3)"
                }} />
              ))}
            </div>
            {/* 纪元阶段标签 */}
            <div style={{ display: "flex", marginTop: "6px", position: "relative", height: "1.6rem" }}>
              {[
                { label: "奇点", start: 0, end: 5, key: "singularity" },
                { label: "粒子海洋", start: 5, end: 25, key: "soup" },
                { label: "恒星诞生", start: 25, end: 50, key: "first_stars" },
                { label: "星系演化", start: 50, end: 90, key: "galactic" },
                { label: "蓝色行星", start: 90, end: 100, key: "pale_blue_dot" }
              ].map((ep) => {
                const isActive = currentEpoch === ep.key;
                const width = ep.end - ep.start;
                return (
                  <div key={ep.key} style={{
                    position: "absolute",
                    left: `${ep.start}%`,
                    width: `${width}%`,
                    textAlign: "center",
                    transition: "all 0.5s ease"
                  }}>
                    <span style={{
                      fontSize: "0.6rem",
                      letterSpacing: "1px",
                      color: isActive ? epochPreset.color : "rgba(255,255,255,0.3)",
                      fontWeight: isActive ? "bold" : "normal",
                      textShadow: isActive ? `0 0 8px ${epochPreset.color}` : "none",
                      whiteSpace: "nowrap"
                    }}>
                      {ep.label}
                    </span>
                  </div>
                );
              })}
            </div>
            {/* 当前纪元与宇宙时间 */}
            <div style={{ display: "flex", gap: "2rem", marginTop: "0.6rem", justifyContent: "center" }}>
              <span style={{ color: epochPreset.color, fontSize: "0.8rem", letterSpacing: "2px", fontWeight: "bold", opacity: 0.9 }}>
                EPOCH: {epochTextMap[currentEpoch]}
              </span>
              <span style={{ color: "rgba(255,255,255,0.5)", fontSize: "0.8rem", letterSpacing: "2px" }}>
                COSMIC TIME: {currentTimeStr}
              </span>
            </div>
          </div>
        </div>
        )}

        {/* 顶部中央 —— 地图模式：朝代名称 */}
        {mode === "map" && (
        <div style={{
          position: "absolute",
          top: "4rem",
          left: "50%",
          transform: "translateX(-50%)",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: "0.5rem"
        }}>
          <span style={{ color: "rgba(255, 255, 255, 0.5)", fontSize: "0.85rem", letterSpacing: "4px" }}>中国版图演化</span>
          <motion.h1
            key={currentMapEra.id}
            initial={{ opacity: 0, y: -20, filter: "blur(10px)" }}
            animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
            transition={{ duration: 1.2, ease: "easeOut" }}
            style={{
              margin: 0,
              color: "#fff",
              fontSize: "2.5rem",
              fontWeight: "900",
              letterSpacing: "3px",
              textShadow: `0 0 25px ${currentMapEra.color}`
            }}
          >
            {currentMapEra.dynasty}
          </motion.h1>
          <span style={{ color: currentMapEra.color, fontSize: "1rem", fontWeight: "bold", letterSpacing: "2px" }}>
            {formatMapYear(currentMapEra.year)}
          </span>

          {/* 时间轴滑块 */}
          <div style={{ width: "600px", marginTop: "1.5rem", pointerEvents: "auto" }}>
            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "6px" }}>
              <span style={{ color: "rgba(255,255,255,0.5)", fontSize: "0.7rem" }}>夏朝 约前2070年</span>
              <span style={{ color: "rgba(255,255,255,0.5)", fontSize: "0.7rem" }}>2025年</span>
            </div>
            <input
              type="range"
              min="0"
              max="100"
              step="1"
              value={mapProgress}
              onChange={(e) => setMapProgress(parseFloat(e.target.value))}
              style={{ width: "100%", accentColor: currentMapEra.color, cursor: "pointer", height: "6px" }}
            />
            {/* 朝代标记 */}
            <div style={{ position: "relative", height: "1.2rem", marginTop: "4px" }}>
              {MAP_ERAS.map((era, i) => {
                const pos = (i / (MAP_ERAS.length - 1)) * 100;
                const isActive = currentMapEra.id === era.id;
                return (
                  <span
                    key={era.id}
                    style={{
                      position: "absolute",
                      left: `${pos}%`,
                      transform: "translateX(-50%)",
                      fontSize: "0.55rem",
                      color: isActive ? currentMapEra.color : "rgba(255,255,255,0.25)",
                      fontWeight: isActive ? "bold" : "normal",
                      whiteSpace: "nowrap",
                      transition: "all 0.3s ease"
                    }}
                  >
                    {era.dynasty}
                  </span>
                );
              })}
            </div>
            {/* 自动播放按钮 */}
            <div style={{ display: "flex", justifyContent: "center", gap: "1rem", marginTop: "0.8rem" }}>
              <button
                onClick={() => setMapAutoPlay(!mapAutoPlay)}
                style={{
                  padding: "6px 16px",
                  borderRadius: "16px",
                  border: `1px solid ${currentMapEra.color}60`,
                  background: mapAutoPlay ? currentMapEra.color : "transparent",
                  color: mapAutoPlay ? "#000" : currentMapEra.color,
                  cursor: "pointer",
                  fontSize: "0.7rem",
                  fontWeight: "bold",
                  letterSpacing: "2px",
                  transition: "all 0.3s ease"
                }}
              >
                {mapAutoPlay ? "暂停" : "自动播放"}
              </button>
            </div>
          </div>
        </div>
        )}

        {/* 左侧进化日志模块 —— 宇宙模式 */}
        {mode === "cosmic" && (
        <div style={{ 
          position: "absolute", 
          left: "2rem", 
          top: "2rem", 
          width: "320px", 
          display: "flex", 
          flexDirection: "column", 
          gap: "1rem" 
        }}>
          <h2 style={{ color: "#ffffff", opacity: 0.8, fontSize: "1rem", letterSpacing: "2px", margin: 0 }}>EVOLUTION LOG</h2>
          <div style={{ display: "flex", flexDirection: "column", gap: "0.8rem" }}>
            <AnimatePresence>
              {logs.map((log) => (
                <motion.div
                  key={log.id}
                  initial={{ opacity: 0, x: -20, scale: 0.95 }}
                  animate={{ opacity: 1, x: 0, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.9, filter: "blur(4px)" }}
                  transition={{ duration: 0.4, ease: "easeOut" }}
                  style={{
                    background: "rgba(255, 255, 255, 0.08)",
                    border: "1px solid rgba(255, 255, 255, 0.15)",
                    borderRadius: "12px",
                    padding: "1rem",
                    backdropFilter: "blur(12px)",
                    boxShadow: "0 8px 32px 0 rgba(0, 0, 0, 0.3)"
                  }}
                >
                  <p style={{ margin: 0, color: "#fff", fontSize: "0.95rem", fontWeight: "bold", display: "flex", alignItems: "center", gap: "8px" }}>
                    <span style={{ color: epochPreset.color, fontSize: "1.2rem" }}>•</span> 
                    {log.command}
                  </p>
                  <p style={{ margin: "0.5rem 0 0 0", color: "rgba(255, 255, 255, 0.7)", fontSize: "0.8rem", lineHeight: "1.4" }}>
                    {log.details}
                  </p>
                </motion.div>
              ))}
            </AnimatePresence>
            {logs.length === 0 && (
              <p style={{ color: "rgba(255, 255, 255, 0.4)", fontSize: "0.9rem", margin: 0 }}>等待源生命体介入...</p>
            )}
          </div>
        </div>
        )}

        {/* 左侧日志模块 —— 地图模式 */}
        {mode === "map" && (
        <div style={{
          position: "absolute",
          left: "2rem",
          top: "2rem",
          width: "320px",
          display: "flex",
          flexDirection: "column",
          gap: "1rem"
        }}>
          <h2 style={{ color: "#ffffff", opacity: 0.8, fontSize: "1rem", letterSpacing: "2px", margin: 0 }}>探索日志</h2>
          <div style={{ display: "flex", flexDirection: "column", gap: "0.8rem" }}>
            <AnimatePresence>
              {mapLogs.map((log) => (
                <motion.div
                  key={log.id}
                  initial={{ opacity: 0, x: -20, scale: 0.95 }}
                  animate={{ opacity: 1, x: 0, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.9, filter: "blur(4px)" }}
                  transition={{ duration: 0.4, ease: "easeOut" }}
                  style={{
                    background: "rgba(255, 255, 255, 0.08)",
                    border: "1px solid rgba(255, 255, 255, 0.15)",
                    borderRadius: "12px",
                    padding: "1rem",
                    backdropFilter: "blur(12px)",
                    boxShadow: "0 8px 32px 0 rgba(0, 0, 0, 0.3)"
                  }}
                >
                  <p style={{ margin: 0, color: "#fff", fontSize: "0.95rem", fontWeight: "bold", display: "flex", alignItems: "center", gap: "8px" }}>
                    <span style={{ color: currentMapEra.color, fontSize: "1.2rem" }}>•</span>
                    {log.command}
                  </p>
                  <p style={{ margin: "0.5rem 0 0 0", color: "rgba(255, 255, 255, 0.7)", fontSize: "0.8rem", lineHeight: "1.4" }}>
                    {log.details}
                  </p>
                </motion.div>
              ))}
            </AnimatePresence>
            {mapLogs.length === 0 && (
              <p style={{ color: "rgba(255, 255, 255, 0.4)", fontSize: "0.9rem", margin: 0 }}>拖动时间轴或输入指令探索历史...</p>
            )}
          </div>
        </div>
        )}

        {/* 底部透明输入框 */}
        <div style={{
          position: "absolute",
          bottom: "4rem",
          left: "50%",
          transform: "translateX(-50%)",
          width: "500px",
          maxWidth: "90vw",
          pointerEvents: "auto"
        }}>
          <form onSubmit={mode === "cosmic" ? handleSubmit : handleMapSubmit} style={{ position: "relative" }}>
            <input
              type="text"
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              readOnly={isLoading}
              placeholder={
                isLoading
                  ? (mode === "cosmic" ? "正在与源生命体通信..." : "正在查询历史信息...")
                  : (mode === "cosmic" ? '输入指令以影响进化，例如："让你变得更狂暴"' : '输入你感兴趣的历史问题，例如："古埃及文明"')
              }
              style={{
                width: "100%",
                padding: "1.2rem 2rem",
                background: "rgba(0, 0, 0, 0.5)",
                border: "1px solid rgba(255, 255, 255, 0.2)",
                borderRadius: "40px",
                color: "#fff",
                fontSize: "1rem",
                outline: "none",
                backdropFilter: "blur(15px)",
                transition: "all 0.3s ease",
                boxShadow: "0 8px 32px 0 rgba(0, 0, 0, 0.3)",
                opacity: isLoading ? 0.6 : 1
              }}
              onFocus={(e) => {
                e.target.style.borderColor = "rgba(255, 255, 255, 0.6)";
                e.target.style.background = "rgba(255, 255, 255, 0.05)";
              }}
              onBlur={(e) => {
                e.target.style.borderColor = "rgba(255, 255, 255, 0.2)";
                e.target.style.background = "rgba(0, 0, 0, 0.5)";
              }}
            />
          </form>
        </div>

        {/* 宇宙演化暂停/继续按钮 */}
        {mode === "cosmic" && (
        <div style={{
          position: "absolute",
          bottom: "8.5rem",
          left: "50%",
          transform: "translateX(-50%)",
          pointerEvents: "auto"
        }}>
          <button
            onClick={() => {
              setCosmicPaused(p => {
                const next = !p;
                gameState.timeScale = next ? 0 : timeScaleVal;
                return next;
              });
            }}
            style={{
              background: cosmicPaused ? "rgba(255, 200, 50, 0.15)" : "rgba(255, 255, 255, 0.08)",
              border: `1px solid ${cosmicPaused ? "rgba(255, 200, 50, 0.5)" : "rgba(255, 255, 255, 0.2)"}`,
              borderRadius: "20px",
              color: cosmicPaused ? "#ffc832" : "rgba(255, 255, 255, 0.6)",
              fontSize: "0.75rem",
              padding: "6px 18px",
              cursor: "pointer",
              backdropFilter: "blur(10px)",
              letterSpacing: "2px",
              transition: "all 0.3s ease"
            }}
          >
            {cosmicPaused ? "▶ 继续演化" : "⏸ 暂停演化"}
          </button>
        </div>
        )}

        {/* 右侧状态栏 —— 宇宙模式 */}
        {mode === "cosmic" && (
        <div style={{
          position: "absolute",
          right: "2rem",
          top: "2rem",
          width: "260px",
          pointerEvents: "auto",
          display: "flex",
          flexDirection: "column",
          gap: "0.8rem"
        }}>
          {/* 当前状态面板 */}
          <div style={{
            background: "rgba(0, 0, 0, 0.4)",
            border: `1px solid ${epochPreset.color}30`,
            borderRadius: "12px",
            padding: "1rem 1.2rem",
            backdropFilter: "blur(12px)",
            boxShadow: "0 8px 32px rgba(0,0,0,0.3)"
          }}>
            <div style={{ color: "rgba(255,255,255,0.5)", fontSize: "0.65rem", letterSpacing: "2px", marginBottom: "0.8rem" }}>
              ORGANISM STATUS
            </div>

            {/* 形态状态 */}
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.5rem" }}>
              <span style={{ color: "rgba(255,255,255,0.5)", fontSize: "0.75rem" }}>形态</span>
              <span style={{
                color: sphereProps.shapeState === "berserk" ? "#ff4444" : sphereProps.shapeState === "crystal" ? "#44ccff" : "#aaffaa",
                fontSize: "0.75rem",
                fontWeight: "bold",
                padding: "2px 8px",
                borderRadius: "4px",
                background: sphereProps.shapeState === "berserk" ? "rgba(255,68,68,0.15)" : sphereProps.shapeState === "crystal" ? "rgba(68,204,255,0.15)" : "rgba(170,255,170,0.15)"
              }}>
                {sphereProps.shapeState === "berserk" ? "狂暴" : sphereProps.shapeState === "crystal" ? "结晶" : "有机"}
              </span>
            </div>

            {/* 环境状态 */}
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.5rem" }}>
              <span style={{ color: "rgba(255,255,255,0.5)", fontSize: "0.75rem" }}>环境</span>
              <span style={{
                color: mergedEnvState === "implosion" ? "#cc44ff" : mergedEnvState === "snow" ? "#88ccff" : "#cccccc",
                fontSize: "0.75rem",
                fontWeight: "bold",
                padding: "2px 8px",
                borderRadius: "4px",
                background: mergedEnvState === "implosion" ? "rgba(204,68,255,0.15)" : mergedEnvState === "snow" ? "rgba(136,204,255,0.15)" : "rgba(204,204,204,0.1)"
              }}>
                {mergedEnvState === "implosion" ? "内爆坍缩" : mergedEnvState === "snow" ? "粒子风暴" : "稳定"}
              </span>
            </div>

            {/* 生存天数 */}
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.5rem" }}>
              <span style={{ color: "rgba(255,255,255,0.5)", fontSize: "0.75rem" }}>存活天数</span>
              <span style={{ color: "#fff", fontSize: "0.75rem", fontWeight: "bold", fontFamily: "monospace" }}>
                {sphereProps.survivalDays.toLocaleString()}
              </span>
            </div>

            {/* 进化次数 */}
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.5rem" }}>
              <span style={{ color: "rgba(255,255,255,0.5)", fontSize: "0.75rem" }}>进化次数</span>
              <span style={{ color: "#fff", fontSize: "0.75rem", fontWeight: "bold", fontFamily: "monospace" }}>
                {evolutionCount}
              </span>
            </div>

            {/* 附肢列表 */}
            <div style={{ marginTop: "0.3rem" }}>
              <span style={{ color: "rgba(255,255,255,0.5)", fontSize: "0.75rem" }}>附肢</span>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "4px", marginTop: "0.4rem" }}>
                {mergedAppendages.length > 0 ? mergedAppendages.map((a) => (
                  <span key={a} style={{
                    color: epochPreset.color,
                    fontSize: "0.65rem",
                    padding: "2px 6px",
                    borderRadius: "4px",
                    border: `1px solid ${epochPreset.color}40`,
                    background: `${epochPreset.color}10`
                  }}>
                    {a === "rings" ? "环带" : a === "core" ? "核心" : a === "shell" ? "外壳" : a === "tentacles" ? "触手" : a === "satellites" ? "卫星" : a}
                  </span>
                )) : (
                  <span style={{ color: "rgba(255,255,255,0.3)", fontSize: "0.65rem" }}>无</span>
                )}
              </div>
            </div>
          </div>

          {/* 最近干预结果 */}
          {logs.length > 0 && (
            <motion.div
              key={logs[0].id}
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5 }}
              style={{
                background: "rgba(0, 0, 0, 0.4)",
                border: `1px solid ${epochPreset.color}30`,
                borderRadius: "12px",
                padding: "1rem 1.2rem",
                backdropFilter: "blur(12px)",
                boxShadow: "0 8px 32px rgba(0,0,0,0.3)"
              }}
            >
              <div style={{ color: "rgba(255,255,255,0.5)", fontSize: "0.65rem", letterSpacing: "2px", marginBottom: "0.6rem" }}>
                LATEST INTERVENTION
              </div>
              <div style={{ color: epochPreset.color, fontSize: "0.8rem", fontWeight: "bold", marginBottom: "0.4rem" }}>
                {logs[0].command}
              </div>
              <div style={{ color: "rgba(255,255,255,0.6)", fontSize: "0.7rem", lineHeight: "1.4" }}>
                {logs[0].details}
              </div>
            </motion.div>
          )}
        </div>
        )}

        {/* 右侧状态栏 —— 地图模式 */}
        {mode === "map" && (
        <div style={{
          position: "absolute",
          right: "2rem",
          top: "2rem",
          width: "280px",
          pointerEvents: "auto",
          display: "flex",
          flexDirection: "column",
          gap: "0.8rem",
          maxHeight: "calc(100vh - 10rem)",
          overflowY: "auto"
        }}>
          {/* 朝代大事记 */}
          <div style={{
            background: "rgba(0, 0, 0, 0.4)",
            border: `1px solid ${currentMapEra.color}30`,
            borderRadius: "12px",
            padding: "1rem 1.2rem",
            backdropFilter: "blur(12px)",
            boxShadow: "0 8px 32px rgba(0,0,0,0.3)"
          }}>
            <div style={{ color: currentMapEra.color, fontSize: "0.7rem", letterSpacing: "2px", marginBottom: "0.8rem", fontWeight: "bold" }}>
              {currentMapEra.dynasty} · 大事记
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: "0.6rem" }}>
              {currentMapEra.events.map((event, i) => (
                <div key={i} style={{ display: "flex", gap: "8px", alignItems: "flex-start" }}>
                  <span style={{ color: currentMapEra.color, fontSize: "0.6rem", marginTop: "3px" }}>▸</span>
                  <span style={{ color: "rgba(255,255,255,0.8)", fontSize: "0.7rem", lineHeight: "1.4" }}>{event}</span>
                </div>
              ))}
            </div>
          </div>

          {/* 帝王世系 */}
          <div style={{
            background: "rgba(0, 0, 0, 0.4)",
            border: `1px solid ${currentMapEra.color}20`,
            borderRadius: "12px",
            padding: "1rem 1.2rem",
            backdropFilter: "blur(12px)",
            boxShadow: "0 8px 32px rgba(0,0,0,0.3)"
          }}>
            <div style={{ color: currentMapEra.color, fontSize: "0.7rem", letterSpacing: "2px", marginBottom: "0.8rem", fontWeight: "bold" }}>
              帝王世系
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem" }}>
              {currentMapEra.emperors.map((line, i) => (
                <div key={i} style={{ color: "rgba(255,255,255,0.75)", fontSize: "0.68rem", lineHeight: "1.5", letterSpacing: "0.5px" }}>
                  {line}
                </div>
              ))}
            </div>
          </div>

          {/* 同时期世界文明 */}
          <div style={{
            background: "rgba(0, 0, 0, 0.4)",
            border: "1px solid rgba(136,170,255,0.2)",
            borderRadius: "12px",
            padding: "1rem 1.2rem",
            backdropFilter: "blur(12px)",
            boxShadow: "0 8px 32px rgba(0,0,0,0.3)"
          }}>
            <div style={{ color: "rgba(136,170,255,0.7)", fontSize: "0.7rem", letterSpacing: "2px", marginBottom: "0.8rem", fontWeight: "bold" }}>
              同时期世界文明
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: "0.7rem" }}>
              {currentMapEra.contemporary.map((civ, i) => (
                <div key={i}>
                  <div style={{ color: "#88aaff", fontSize: "0.75rem", fontWeight: "bold", marginBottom: "2px" }}>
                    {civ.name}
                  </div>
                  <div style={{ color: "rgba(255,255,255,0.6)", fontSize: "0.65rem", lineHeight: "1.3" }}>
                    {civ.detail}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* 最近探索结果 */}
          {mapLogs.length > 0 && (
            <motion.div
              key={mapLogs[0].id}
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5 }}
              style={{
                background: "rgba(0, 0, 0, 0.4)",
                border: `1px solid ${currentMapEra.color}30`,
                borderRadius: "12px",
                padding: "1rem 1.2rem",
                backdropFilter: "blur(12px)",
                boxShadow: "0 8px 32px rgba(0,0,0,0.3)"
              }}
            >
              <div style={{ color: "rgba(255,255,255,0.5)", fontSize: "0.65rem", letterSpacing: "2px", marginBottom: "0.6rem" }}>
                最近探索
              </div>
              <div style={{ color: currentMapEra.color, fontSize: "0.8rem", fontWeight: "bold", marginBottom: "0.4rem" }}>
                {mapLogs[0].command}
              </div>
              <div style={{ color: "rgba(255,255,255,0.6)", fontSize: "0.7rem", lineHeight: "1.4" }}>
                {mapLogs[0].details}
              </div>
            </motion.div>
          )}
        </div>
        )}

        {/* 右侧隐藏式实验室控制台 */}
        <div style={{
          position: "absolute",
          right: "2rem",
          bottom: "4rem",
          pointerEvents: "auto",
          background: "rgba(0, 0, 0, 0.4)",
          border: `1px solid ${epochPreset.color}40`,
          borderRadius: "12px",
          padding: "1.5rem",
          backdropFilter: "blur(12px)",
          boxShadow: "0 0 20px rgba(0,0,0,0.3)",
          display: "flex",
          flexDirection: "column",
          gap: "1.5rem",
          width: "250px"
        }}>
          <div>
            <div style={{ display: "flex", justifyContent: "space-between", color: "#fff", fontSize: "0.85rem", letterSpacing: "2px", marginBottom: "0.5rem" }}>
              <span>TIME SCALE</span>
              <span style={{ color: epochPreset.color, fontWeight: "bold" }}>{timeScaleVal.toFixed(1)}x</span>
            </div>
            <input
              type="range"
              min="0.1"
              max="5.0"
              step="0.1"
              value={timeScaleVal}
              onChange={(e) => {
                const val = parseFloat(e.target.value);
                setTimeScaleVal(val);
                gameState.timeScale = val;
              }}
              style={{ width: "100%", accentColor: epochPreset.color, cursor: "pointer" }}
            />
          </div>

          <button
            onClick={takeSnapshot}
            style={{
              padding: "0.8rem",
              background: "transparent",
              border: `1px solid ${epochPreset.color}`,
              color: epochPreset.color,
              borderRadius: "8px",
              cursor: "pointer",
              fontWeight: "bold",
              letterSpacing: "2px",
              transition: "all 0.3s ease"
            }}
            onMouseOver={(e) => {
              e.currentTarget.style.background = epochPreset.color;
              e.currentTarget.style.color = "#000";
            }}
            onMouseOut={(e) => {
              e.currentTarget.style.background = "transparent";
              e.currentTarget.style.color = epochPreset.color;
            }}
          >
            [ SNAPSHOT 4K ]
          </button>
        </div>
      </div>
      )}

      {/* 底部版权署名 */}
      {showUI && (
        <div style={{ 
          position: 'absolute', 
          bottom: '1rem', 
          width: '100%', 
          textAlign: 'center', 
          color: 'rgba(255,255,255,0.2)', 
          pointerEvents: 'none', 
          fontSize: '0.75rem', 
          letterSpacing: '3px', 
          zIndex: 5 
        }}>
          Powered by Symbiotic AI - Year 2026
        </div>
      )}

      {/* 究极爆发全屏白光 */}
      <AnimatePresence>
        {isExploding && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 1.5, ease: "easeOut" }}
            style={{
              position: "absolute",
              inset: 0,
              background: "#ffffff",
              zIndex: 40,
              pointerEvents: "none",
              mixBlendMode: "screen"
            }}
          />
        )}
      </AnimatePresence>

      {/* 升维神谕 (Ascension Oracle) */}
      <AnimatePresence>
        {isAscending && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 2 }}
            style={{
              position: "absolute",
              inset: 0,
              display: "flex",
              justifyContent: "center",
              alignItems: "center",
              zIndex: 50,
              background: "#ffffff"
            }}
          >
            <div style={{ 
              maxWidth: "800px", 
              textAlign: "center", 
              display: "flex", 
              flexDirection: "column", 
              alignItems: "center",
              gap: "3rem"
            }}>
              <h2 style={{ fontSize: "1.2rem", letterSpacing: "10px", color: "#666", fontWeight: "normal", margin: 0 }}>
                - 第 {era} 纪元 终焉 -
              </h2>
              
              {oracle ? (
                <motion.p
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 1.5, delay: 0.5 }}
                  style={{ 
                    fontSize: "2rem", 
                    lineHeight: "1.8", 
                    color: "#000", 
                    fontWeight: "300",
                    fontFamily: "serif",
                    margin: 0
                  }}
                >
                  {oracle}
                </motion.p>
              ) : (
                <p style={{ fontSize: "1.5rem", color: "#999", letterSpacing: "5px" }}>正在解析高维神谕...</p>
              )}

              {oracle && (
                <motion.button
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ duration: 1, delay: 2 }}
                  onClick={() => {
                    setIsAscending(false);
                    setProgress(0);
                    setEra(prev => prev + 1);
                    gameState.consumedDebris = 0;
                    gameState.absorbedRadiation = 0;
                    setSphereProps(prev => ({
                      ...prev,
                      shapeState: "organic",
                      evolutionPath: `第 ${era + 1} 纪元 - 初生体`,
                      survivalDays: 0,
                      appendages: [],
                      satelliteLayout: "none",
                      nodeFormation: "quantum"
                    }));
                    setLogs([{
                      id: Math.random().toString(36).substring(7),
                      command: "[纪元重启]",
                      details: "世界已重置，等待新的进化路径。",
                      timestamp: new Date()
                    }]);
                  }}
                  style={{
                    padding: "1rem 3rem",
                    background: "transparent",
                    border: "1px solid #000",
                    color: "#000",
                    borderRadius: "40px",
                    cursor: "pointer",
                    fontWeight: "bold",
                    fontSize: "1rem",
                    letterSpacing: "4px",
                    transition: "all 0.3s ease"
                  }}
                  onMouseOver={(e) => {
                    e.currentTarget.style.background = "#000";
                    e.currentTarget.style.color = "#fff";
                  }}
                  onMouseOut={(e) => {
                    e.currentTarget.style.background = "transparent";
                    e.currentTarget.style.color = "#000";
                  }}
                >
                  开启 第 {era + 1} 纪元
                </motion.button>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </main>
  );
}
