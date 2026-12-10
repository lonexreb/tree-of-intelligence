import { test, expect, type Page } from "@playwright/test";
import cards from "../fixtures/cards_attention.json" with { type: "json" };
import type { LessonVideo, MicroLesson, PaperReading } from "../../shared/types";

const revision = "adam-test-v1";
const reading: PaperReading = {
  revision, language:"zh-CN", sourceUrl:"https://arxiv.org/pdf/1412.6980v9", sourceVersion:"arXiv v9",
  provenance:"测试精读内容，模拟数据不代表视频已生成。",
  sources:[{id:"algorithm",label:"Algorithm 1",url:"https://arxiv.org/pdf/1412.6980v9#page=2",page:2,section:"§2"}],
  chapters:[
    {id:"intuition",title:"更新方向",question:"为什么需要两个平均值？",explanation:"观察方向和梯度平方的不同作用。",diagram:{type:"cycle",steps:["梯度","统计量","更新"]},caption:"根据 Algorithm 1 重新绘制。",sourceIds:["algorithm"],kind:"paper"},
    {id:"example",title:"手算一步",question:"第一步会走多远？",explanation:"用一个原创的一维例子检查公式。",diagram:{type:"steps",lines:[{expr:"g = 2",why:"计算梯度"},{expr:"m = 0.2",why:"指数平均"}]},caption:"原创演算示例，不是论文实验结果。",sourceIds:["algorithm"],kind:"worked-example"},
  ],
};
const video = (status: LessonVideo["status"], extra: Partial<LessonVideo> = {}): LessonVideo => ({status,revision,message:`视频状态：${status}`,...extra});
const lesson = (state: LessonVideo): MicroLesson => ({
  ...cards.lesson as MicroLesson,
  paper:{...(cards.lesson as MicroLesson).paper,id:"W2156983976",title:"Adam: A Method for Stochastic Optimization"},
  reading,video:state,
});
async function sendLesson(page: Page, payload: object) {
  await page.locator("iframe").evaluate((node:HTMLIFrameElement,payload) => {
    node.contentWindow!.postMessage({jsonrpc:"2.0",method:"ui/notifications/tool-result",params:{content:[{type:"text",text:"Test lesson"}],structuredContent:payload}},"*");
  },payload);
}
async function mockCalls(page: Page, initial: LessonVideo) {
  const calls: string[] = [];
  await page.route("https://resource2.heygen.ai/**",route => route.abort());
  await page.route("**/mcp",route => {
    const message = route.request().method() === "POST" ? route.request().postDataJSON() : undefined;
    if (message?.method !== "tools/call") return route.continue();
    const name = message.params?.name;
    calls.push(name);
    let structuredContent: object;
    if (name === "get_micro_lesson") structuredContent = {view:"cards",lesson:lesson(initial)};
    else if (name === "start_lesson_video") structuredContent = {view:"cards",lesson:lesson(video("queued"))};
    else if (name === "get_lesson_video") structuredContent = {video:video("ready",{url:"https://resource2.heygen.ai/videos/adam-test.mp4",pageUrl:"https://app.heygen.com/videos/adam-test"})};
    else if (name === "log_interaction") structuredContent = {ok:true};
    else return route.continue();
    return route.fulfill({json:{jsonrpc:"2.0",id:message.id,result:{content:[{type:"text",text:"Mocked test response"}],structuredContent}}});
  });
  return calls;
}

test("Teach me opens cited reading, submits once and polls to a video player",async({page}) => {
  const calls = await mockCalls(page,video("idle"));
  await page.goto("/?fixture=roadmap");
  const panel = page.frameLocator("iframe");
  await panel.getByRole("button",{name:"Teach me",exact:true}).first().click();
  await expect(panel.getByRole("region",{name:"论文全文精读"})).toBeVisible();
  await expect(panel.getByText("视频状态：queued",{exact:true})).toBeVisible();
  expect(calls.filter(name => name === "start_lesson_video")).toHaveLength(1);
  await expect(panel.getByRole("link",{name:"Algorithm 1",exact:true})).toHaveAttribute("href",/1412\.6980v9#page=2$/);
  await panel.getByRole("button",{name:"2. 手算一步",exact:true}).click();
  await expect(panel.getByText("原创演算示例 · 非论文实验",{exact:false})).toBeVisible();
  const diagram = panel.locator(".reading-chapter .diagram");
  await expect(diagram).not.toContainText("m = 0.2");
  await panel.getByRole("button",{name:"展开下一步",exact:true}).click();
  await expect(diagram).toContainText("m = 0.2");
  await expect(panel.locator("video")).toHaveAttribute("src","https://resource2.heygen.ai/videos/adam-test.mp4",{timeout:15000});
  await expect(panel.locator("video")).toHaveAttribute("controls","");
  expect(calls.filter(name => name === "get_lesson_video")).toHaveLength(1);
  expect(calls.filter(name => name === "start_lesson_video")).toHaveLength(1);
});

test("an unavailable video retains full reading and does not submit a generation",async({page}) => {
  const calls = await mockCalls(page,video("unavailable",{message:"尚未配置 HeyGen。"}));
  await page.setViewportSize({width:360,height:800});
  await page.goto("/?fixture=roadmap");
  const panel = page.frameLocator("iframe");
  await panel.getByRole("button",{name:"Teach me",exact:true}).first().click();
  await expect(panel.getByText("尚未配置 HeyGen。",{exact:true})).toBeVisible();
  await expect(panel.getByRole("button",{name:"生成讲解视频",exact:true})).toHaveCount(0);
  await expect(panel.getByRole("heading",{name:"为什么需要两个平均值？",exact:true})).toBeVisible();
  expect(calls).not.toContain("start_lesson_video");
  expect(await page.frames()[1].evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({path:"test-results/adam-reading-mobile.png"});
});

test("a rejected video submission shows its specific error after the view transition",async({page}) => {
  await mockCalls(page,video("idle"));
  let submittedPaper: string | undefined;
  await page.route("**/mcp",route => {
    const message = route.request().method() === "POST" ? route.request().postDataJSON() : undefined;
    if (message?.params?.name !== "start_lesson_video") return route.fallback();
    submittedPaper = message.params.arguments.paperId;
    return route.fulfill({json:{jsonrpc:"2.0",id:message.id,result:{isError:true,content:[{type:"text",text:"需要登录后才能生成视频。"}]}}});
  });
  await page.goto("/?fixture=roadmap");
  const panel = page.frameLocator("iframe");
  await panel.getByRole("button",{name:"Teach me",exact:true}).first().click();
  await expect(panel.locator(".lesson-video").getByRole("alert")).toHaveText("需要登录后才能生成视频。");
  await expect(panel.getByRole("region",{name:"论文全文精读"})).toBeVisible();
  expect(submittedPaper).toBe(lesson(video("idle")).paper.id);
  await expect(panel.locator("footer").getByRole("status")).toHaveText("Connected");
  await expect(panel.getByRole("button",{name:"Refresh workspace",exact:true})).toBeEnabled();
});

test("an expired video can refresh its playback URL without submitting another generation",async({page}) => {
  const calls = await mockCalls(page,video("ready",{url:"https://resource2.heygen.ai/videos/expired-test.mp4",pageUrl:"https://app.heygen.com/videos/adam-test"}));
  await page.goto("/?fixture=roadmap");
  const panel = page.frameLocator("iframe");
  await panel.getByRole("button",{name:"Teach me",exact:true}).first().click();
  const player = panel.locator("video");
  await expect(player).toHaveAttribute("src","https://resource2.heygen.ai/videos/expired-test.mp4");
  await player.evaluate(node => node.dispatchEvent(new Event("error")));
  await expect(panel.getByText("视频暂时无法在面板内播放，请打开下方视频链接。",{exact:true})).toBeVisible();
  await panel.getByRole("button",{name:"检查视频状态",exact:true}).click();
  await expect(player).toHaveAttribute("src","https://resource2.heygen.ai/videos/adam-test.mp4");
  await expect(panel.getByRole("link",{name:"打开视频 ↗",exact:true})).toHaveAttribute("href","https://app.heygen.com/videos/adam-test");
  expect(calls.filter(name => name === "get_lesson_video")).toHaveLength(1);
  expect(calls).not.toContain("start_lesson_video");
});

test("Adam simulation advances from theta 2 to 1.9 and resets when its learning rate changes",async({page}) => {
  const calls = await mockCalls(page,video("unavailable"));
  await page.goto("/?fixture=roadmap");
  const panel = page.frameLocator("iframe");
  await panel.getByRole("button",{name:"Teach me",exact:true}).first().click();
  const lab = panel.getByRole("region",{name:"Adam 一维演算",exact:true});
  const theta = lab.getByLabel("当前参数",{exact:true});
  await expect(theta).toHaveText("2.0000");
  await lab.getByRole("button",{name:"运行一步 Adam",exact:true}).click();
  await expect(theta).toHaveText("1.9000");
  await expect(lab.getByRole("img")).toHaveAccessibleName(/第 1 步，参数 1.9000/);
  await lab.getByRole("slider",{name:"演示步长",exact:true}).focus();
  await page.keyboard.press("End");
  await expect(theta).toHaveText("2.0000");
  await lab.getByRole("button",{name:"运行一步 Adam",exact:true}).click();
  await expect(theta).toHaveText("1.5000");
  await lab.getByRole("button",{name:"重置演算",exact:true}).click();
  await expect(theta).toHaveText("2.0000");
  expect(calls).not.toContain("start_lesson_video");
});

test("ready videos are reused, and demo reading never starts or polls jobs",async({page}) => {
  const ready = video("ready",{url:"https://resource2.heygen.ai/videos/adam-test.mp4"});
  const calls = await mockCalls(page,ready);
  await page.goto("/?fixture=roadmap");
  const panel = page.frameLocator("iframe");
  await panel.getByRole("button",{name:"Teach me",exact:true}).first().click();
  await expect(panel.locator("video")).toBeVisible();
  expect(calls).not.toContain("start_lesson_video");
  await sendLesson(page,{view:"cards",lesson:lesson(video("queued")),demo:{source:"bundled-fixture",label:"Demo · sample data, not live research"}});
  await expect(panel.getByRole("button",{name:"检查视频状态",exact:true})).toBeDisabled();
  await expect(panel.locator("video")).toHaveCount(0);
  expect(calls).not.toContain("get_lesson_video");
});

for (const corrupt of ["unsafe-url","missing-source","bad-diagram","mismatched-revision"] as const) {
  test(`rejects ${corrupt} in full-paper payloads`,async({page}) => {
    await mockCalls(page,video("unavailable"));
    await page.goto("/");
    const panel = page.frameLocator("iframe");
    await expect(panel.getByRole("status")).toHaveText("Connected");
    const broken = JSON.parse(JSON.stringify(lesson(video("unavailable"))));
    if (corrupt === "unsafe-url") broken.video = video("ready",{url:"javascript:alert(1)"});
    if (corrupt === "missing-source") broken.reading.chapters[0].sourceIds = ["not-in-sources"];
    if (corrupt === "bad-diagram") broken.reading.chapters[0].diagram = {type:"steps",lines:"not-an-array"};
    if (corrupt === "mismatched-revision") broken.video.revision = "old-revision";
    await sendLesson(page,{view:"cards",lesson:broken});
    await expect(panel.getByRole("status")).toHaveText("Unsupported workspace payload.");
    await expect(panel.getByRole("heading",{name:"Your workspace starts here"})).toBeVisible();
    await expect(panel.locator("video")).toHaveCount(0);
  });
}

test("the real Adam tool opens eleven cited chapters, six cards and a working bowl",async({page}) => {
  const calls: string[] = [];
  const errors: string[] = [];
  page.on("pageerror",error => errors.push(error.message));
  page.on("request",request => {
    if (!request.url().endsWith("/mcp") || request.method() !== "POST") return;
    const message = request.postDataJSON();
    if (message?.method === "tools/call") calls.push(message.params.name);
  });
  await page.setViewportSize({width:1100,height:1100});
  const lessonResponse = page.waitForResponse(response => {
    if (!response.url().endsWith("/mcp") || response.request().method() !== "POST") return false;
    const message = response.request().postDataJSON();
    return message?.method === "tools/call" && message.params?.name === "get_micro_lesson";
  });
  await page.goto("/?lesson=adam");
  const data = (await (await lessonResponse).json()).result.structuredContent;
  expect(data.lesson.video.status).toBe("unavailable");
  expect(data.lesson.paper.id).toBe("W2964121744");
  const panel = page.frameLocator("iframe");
  await expect(page.locator("#host-status")).toContainText("Adam curated full-paper lesson (real tool)");
  await expect(panel.locator(".lesson-video .video-state")).toContainText(/视频尚未就绪|讲解视频尚未发布/);
  await expect(panel.getByRole("navigation",{name:"精读章节"}).getByRole("button")).toHaveCount(11);
  await expect(panel.locator(".nav .dot")).toHaveCount(6);
  await expect(panel.locator(".head")).toContainText("Card 1 of 6");
  await expect(panel.getByRole("link",{name:"Diederik P. Kingma · 作者主页",exact:true})).toHaveAttribute("href","https://dpkingma.com/");
  const lab = panel.getByRole("region",{name:"Adam 一维演算",exact:true});
  await lab.getByRole("button",{name:"运行一步 Adam",exact:true}).click();
  await expect(lab.getByLabel("当前参数",{exact:true})).toHaveText("1.9000");
  await panel.getByRole("button",{name:"2. 两份记忆",exact:true}).click();
  await expect(panel.getByRole("link",{name:"Gabriel Goh · Why Momentum Really Works",exact:true})).toHaveAttribute("href","https://distill.pub/2017/momentum/");
  await expect(panel.locator(".chapter-sources a").first()).toHaveAttribute("href","https://arxiv.org/pdf/1412.6980v9#page=2");
  await panel.getByRole("heading",{name:"一个记方向，一个记尺度，会发生什么？",exact:true}).scrollIntoViewIfNeeded();
  await page.screenshot({path:"test-results/adam-reading-desktop.png",fullPage:true});
  await page.setViewportSize({width:360,height:800});
  await lab.getByRole("heading",{name:"同一个碗形损失，下一步会走到哪里？",exact:true}).scrollIntoViewIfNeeded();
  expect(await page.frames()[1].evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({path:"test-results/adam-reading-mobile.png",fullPage:true});
  await panel.getByRole("button",{name:"Refresh workspace"}).click();
  await expect(panel.getByRole("button",{name:"Refresh workspace"})).toBeEnabled();
  await expect(panel.getByRole("navigation",{name:"精读章节"}).getByRole("button")).toHaveCount(11);
  expect(calls.filter(name => name === "get_micro_lesson")).toHaveLength(2);
  expect(calls).toContain("get_micro_lesson");
  expect(calls).not.toContain("start_lesson_video");
  expect(calls).not.toContain("get_lesson_video");
  expect(errors).toEqual([]);
});
