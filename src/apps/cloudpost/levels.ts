// 1 到 5 是乘客的重量。0 是重 2、会在对岸重新排队的砝码。
export const levels: {
  name: string;
  top: number[];
  bottom: number[];
  targets: number[];
  snow?: boolean;
  tip: string;
}[] = [
  // 夏季，先看这一趟，再学着给后面几趟留人。
  {
    name: '晨铃',
    top: [3],
    bottom: [1],
    targets: [2],
    tip: '点狐狸和小鸡上车，让山顶比山脚重 2',
  },
  {
    name: '风车坡',
    top: [2, 5],
    bottom: [1, 3],
    targets: [3],
    tip: '每车有两座，这一趟要坐满',
  },
  {
    name: '青湖',
    top: [4, 5],
    bottom: [2],
    targets: [3, 4],
    tip: '分两趟送完，一边的车可以空着',
  },
  {
    name: '雏菊田',
    top: [1, 1, 5],
    bottom: [1, 1, 2],
    targets: [2, 1],
    tip: '给末班车留人，每站最多留两位',
  },
  {
    name: '飞鸟岭',
    top: [1, 3, 4],
    bottom: [1, 2],
    targets: [1, 2, 2],
    tip: '三趟都得有人下山，头班该留谁？',
  },
  {
    name: '夏至',
    top: [1, 4, 4, 5],
    bottom: [1, 2, 4],
    targets: [3, 2, 2],
    tip: '山顶的小鸡需要谁陪它下山？',
  },

  // 秋季，能送回来的一份重量，有时比两个乘客更重要。
  {
    name: '铜叶镇',
    top: [0, 3],
    bottom: [4],
    targets: [1],
    tip: '砝码重 2，让它和狐狸坐一车',
  },
  {
    name: '回声谷',
    top: [0, 4, 5],
    bottom: [1, 5],
    targets: [2, 1],
    tip: '砝码到站会再排队，还能坐回来',
  },
  {
    name: '落枫桥',
    top: [0, 3, 5, 5],
    bottom: [2, 2, 4],
    targets: [2, 1, 2],
    tip: '也可以只送砝码，让乘客等一趟',
  },
  {
    name: '雁阵',
    top: [2, 2, 4, 5],
    bottom: [0, 1, 5],
    targets: [3, 1, 3],
    tip: '先把砝码带上山，哪一趟送回去？',
  },
  {
    name: '双子峰',
    top: [2, 3, 5, 5],
    bottom: [0, 2, 2],
    targets: [1, 4, 4],
    tip: '兔子和砝码一样重，谁能再坐回来？',
  },
  {
    name: '暮钟',
    top: [2, 3, 4, 5],
    bottom: [0, 1, 5],
    targets: [1, 1, 3, 3],
    tip: '两声轻，两声重，砝码要跑几个来回？',
  },

  // 冬季，空位也能带回重量。最后两站刻意让同一队人换班次。
  {
    name: '初雪',
    top: [3, 5],
    bottom: [2, 3],
    targets: [1, 3],
    snow: true,
    tip: '上山每空一座，下趟山顶积雪加重 1',
  },
  {
    name: '白松林',
    top: [2, 3, 5],
    bottom: [1, 3, 4],
    targets: [1, 3, 1],
    snow: true,
    tip: '雪只留一趟，空车上山能带回两份',
  },
  {
    name: '雪绒花',
    top: [2, 3, 5],
    bottom: [1, 2, 3],
    targets: [2, 1, 4],
    snow: true,
    tip: '两份雪就能单独拉起一只小鸡',
  },
  {
    name: '冰瀑',
    top: [1, 3, 4, 5],
    bottom: [0, 3, 5],
    targets: [2, 3, 3],
    snow: true,
    tip: '砝码能占一个座，积雪却不用',
  },
  {
    name: '星野',
    top: [0, 3, 4, 5],
    bottom: [1, 2, 3],
    targets: [1, 3, 2, 2],
    snow: true,
    tip: '试试让砝码每一趟都在车上',
  },
  {
    name: '云顶',
    top: [0, 3, 4, 5],
    bottom: [1, 2, 3],
    targets: [2, 2, 2, 1, 4],
    snow: true,
    tip: '还是那群旅客，这次该在哪一趟坐满？',
  },
];
