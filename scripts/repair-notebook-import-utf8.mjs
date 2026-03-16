import pg from "pg";

const { Client } = pg;

const dietLogs = [
  {
    recordDate: "2026-03-07",
    breakfast: "麦当劳猪柳蛋，薯饼，小冰拿铁（无糖脱脂奶）",
    lunch: "Universal 披萨 3 块（鸡肉奶酪），gelato，一点炸鸡排和薯条",
    dinner: "虾仁黄瓜西红柿牛油果酸奶沙拉，米饭",
    snacks: "",
    notes: "",
  },
  {
    recordDate: "2026-03-08",
    breakfast: "咖啡",
    lunch: "麻婆豆腐（瘦牛肉末），西兰花炒腊肠，面包",
    dinner: "中午剩饭，卤牛肉，面包，西红柿炒鸡蛋",
    snacks: "西瓜，桃子",
    notes: "",
  },
  {
    recordDate: "2026-03-09",
    breakfast: "咖啡，茶叶蛋",
    lunch: "卤牛肉，馒头 1.5 个，黄瓜，西红柿蛋汤",
    dinner: "螃蟹，蛋，凉拌包菜胡萝卜，馒头 1 个，一点牛肉",
    snacks: "牛奶椰子水，巧克力脆皮冰糕",
    notes: "",
  },
  {
    recordDate: "2026-03-10",
    breakfast: "咖啡，茶叶蛋 1 个",
    lunch: "卤鸡，牛肉，茶叶蛋 1 个，黄瓜，馒头 2 个",
    dinner: "鸡汤，鸡肉，小白菜，桂花糕 1 个，馒头 1 个，牛奶椰子水",
    snacks: "桃子，西瓜，草莓麻薯 1 个，麻辣鸡丝，薯愿 1 个",
    notes: "",
  },
  {
    recordDate: "2026-03-11",
    breakfast: "咖啡，茶叶蛋 1 个",
    lunch: "鸡汤鸡胸肉 120g，小青菜，馒头 2 个，蘑菇",
    dinner: "西红柿鸡蛋炒虾仁，芹菜炒牛肉，米饭（小），桂花糕 1 个，茶叶蛋 1 个，牛奶椰子水",
    snacks: "桃子，青提",
    notes: "",
  },
];

const fitnessLogs = [
  {
    recordDate: "2026-03-07",
    summary: "练臀，在 city 走路",
    notes: "在 city 走路",
    exercises: [
      { id: "fix-2026-03-07-1", name: "单腿臀桥", sortOrder: 0 },
      { id: "fix-2026-03-07-2", name: "罗马尼亚硬拉", sortOrder: 1 },
    ],
  },
  {
    recordDate: "2026-03-08",
    summary: "半小时椭圆仪",
    notes: "",
    exercises: [{ id: "fix-2026-03-08-1", name: "椭圆仪", durationMinutes: 30, sortOrder: 0 }],
  },
  {
    recordDate: "2026-03-09",
    summary: "练腿，半个小时椭圆仪",
    notes: "",
    exercises: [
      { id: "fix-2026-03-09-1", name: "深蹲", sortOrder: 0 },
      { id: "fix-2026-03-09-2", name: "坐姿腿屈伸", sortOrder: 1 },
      { id: "fix-2026-03-09-3", name: "窄距深蹲", sortOrder: 2 },
      { id: "fix-2026-03-09-4", name: "椭圆仪", durationMinutes: 30, sortOrder: 3 },
    ],
  },
  {
    recordDate: "2026-03-10",
    summary: "陪老公练腿",
    notes: "",
    exercises: [],
  },
  {
    recordDate: "2026-03-11",
    summary: "快走 30 min",
    notes: "本来想练臀，但是腰疼。",
    exercises: [{ id: "fix-2026-03-11-1", name: "快走", durationMinutes: 30, sortOrder: 0 }],
  },
];

const diaryEntry = {
  recordDate: "2026-03-11",
  title: "",
  mood: "",
  tags: [],
  content: [
    "今天降温了，下雨，刮风，上班。",
    "第一批豌豆 21/02/2026 周六种下，二周半。",
    "第二批豌豆 + 韭菜 06/03/2026 周五种下，快一周。",
    "把老公教育了一顿，因为他最近沉迷自己的兴趣爱好，没时间进行家务劳动！",
    "今天晚上他认真做了饭，一起快走，没我跑的快，我上坡嘎嘎猛，看来练腿是有用！",
    "老 Nick 没去上班，没人陪我打屁，只能工作了……他去阿德打枪把头晒爆了。",
    "老公要给我做个日记 App。哼，头一回当甲方，给他提要求！不知道能不能做出来，但是不能耽误陪我玩！",
    "PS：那个 Dota2 英雄叫伐木机！",
  ].join("\n"),
};

async function main() {
  if (!process.env.DATABASE_URL) {
    throw new Error("DATABASE_URL is missing.");
  }

  const client = new Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();

  try {
    await client.query("BEGIN");

    for (const log of dietLogs) {
      await client.query(
        `
          INSERT INTO diet_logs (record_date, breakfast, lunch, dinner, snacks, notes, updated_at)
          VALUES ($1, $2, $3, $4, $5, $6, NOW())
          ON CONFLICT (record_date)
          DO UPDATE SET
            breakfast = EXCLUDED.breakfast,
            lunch = EXCLUDED.lunch,
            dinner = EXCLUDED.dinner,
            snacks = EXCLUDED.snacks,
            notes = EXCLUDED.notes,
            updated_at = NOW()
        `,
        [log.recordDate, log.breakfast, log.lunch, log.dinner, log.snacks, log.notes],
      );
    }

    for (const log of fitnessLogs) {
      await client.query(
        `
          INSERT INTO fitness_logs (record_date, summary, notes, updated_at)
          VALUES ($1, $2, $3, NOW())
          ON CONFLICT (record_date)
          DO UPDATE SET
            summary = EXCLUDED.summary,
            notes = EXCLUDED.notes,
            updated_at = NOW()
        `,
        [log.recordDate, log.summary, log.notes],
      );

      await client.query(`DELETE FROM fitness_exercises WHERE record_date = $1`, [log.recordDate]);

      for (const exercise of log.exercises) {
        await client.query(
          `
            INSERT INTO fitness_exercises (
              id,
              record_date,
              name,
              repetitions,
              sets,
              duration_minutes,
              sort_order
            )
            VALUES ($1, $2, $3, $4, $5, $6, $7)
          `,
          [
            exercise.id,
            log.recordDate,
            exercise.name,
            exercise.repetitions ?? null,
            exercise.sets ?? null,
            exercise.durationMinutes ?? null,
            exercise.sortOrder,
          ],
        );
      }
    }

    await client.query(
      `
        INSERT INTO diary_entries (record_date, title, content, mood, status_tags, updated_at)
        VALUES ($1, $2, $3, $4, $5::jsonb, NOW())
        ON CONFLICT (record_date)
        DO UPDATE SET
          title = EXCLUDED.title,
          content = EXCLUDED.content,
          mood = EXCLUDED.mood,
          status_tags = EXCLUDED.status_tags,
          updated_at = NOW()
      `,
      [
        diaryEntry.recordDate,
        diaryEntry.title,
        diaryEntry.content,
        diaryEntry.mood,
        JSON.stringify(diaryEntry.tags),
      ],
    );

    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    await client.end();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
