import { test, expect, type Page } from "@playwright/test";
import cards from "../fixtures/cards_attention.json" with { type: "json" };
import type { LessonVideo, MicroLesson, PaperReading } from "../../shared/types";

const revision = "adam-test-v1";
const reading: PaperReading = {
  revision, language:"en", sourceUrl:"https://arxiv.org/pdf/1412.6980v9", sourceVersion:"arXiv v9",
  provenance:"Test reading content. Mock data does not mean a video has been generated.",
  sources:[{id:"algorithm",label:"Algorithm 1",url:"https://arxiv.org/pdf/1412.6980v9#page=2",page:2,section:"§2"}],
  chapters:[
    {id:"intuition",title:"Update direction",question:"Why do we need two averages?",explanation:"Observe the different roles of direction and squared gradient.",diagram:{type:"cycle",steps:["Gradient","Moments","Update"]},caption:"Redrawn from Algorithm 1.",sourceIds:["algorithm"],kind:"paper"},
    {id:"example",title:"Work through one step",question:"How far will the first step move?",explanation:"Check the equations with an original one-dimensional example.",diagram:{type:"steps",lines:[{expr:"g = 2",why:"Compute the gradient"},{expr:"m = 0.2",why:"Exponential average"}]},caption:"Original worked example, not a paper experiment.",sourceIds:["algorithm"],kind:"worked-example"},
  ],
};
const video = (status: LessonVideo["status"], extra: Partial<LessonVideo> = {}): LessonVideo => ({status,revision,message:`Video status: ${status}`,...extra});
const lesson = (state: LessonVideo): MicroLesson => ({
  ...cards.lesson as MicroLesson,
  paper:{...(cards.lesson as MicroLesson).paper,id:"W2964121744",title:"Adam: A Method for Stochastic Optimization"},
  reading,video:state,
});
async function sendLesson(page: Page, payload: object) {
  await page.locator("iframe").evaluate((node:HTMLIFrameElement,payload) => {
    node.contentWindow!.postMessage({jsonrpc:"2.0",method:"ui/notifications/tool-result",params:{content:[{type:"text",text:"Test lesson"}],structuredContent:payload}},"*");
  },payload);
}
async function openAdamRoadmap(page: Page) {
  await page.goto("/?fixture=roadmap");
  const panel = page.frameLocator("iframe");
  await expect(panel.locator("footer").getByRole("status")).toHaveText("Connected");
  // The pilot is Adam-only: the clicked paper must match the mocked lesson.
  await sendLesson(page,{view:"roadmap",roadmap:{goal:"Adam video test",stages:[{
    label:"Adam",branch:"optimization",papers:[lesson(video("unavailable")).paper],
  }]}});
  await expect(panel.getByText("Goal: Adam video test",{exact:true})).toBeVisible();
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
  await openAdamRoadmap(page);
  const panel = page.frameLocator("iframe");
  await panel.getByRole("button",{name:"Teach me",exact:true}).first().click();
  await expect(panel.getByRole("region",{name:"Full-paper reading"})).toBeVisible();
  await expect(panel.getByText("Video status: queued",{exact:true})).toBeVisible();
  expect(calls.filter(name => name === "start_lesson_video")).toHaveLength(1);
  await expect(panel.getByRole("link",{name:"Algorithm 1",exact:true})).toHaveAttribute("href",/1412\.6980v9#page=2$/);
  await panel.getByRole("button",{name:"2. Work through one step",exact:true}).click();
  await expect(panel.getByText("Original worked example · not a paper experiment",{exact:false})).toBeVisible();
  const diagram = panel.locator(".reading-chapter .diagram");
  await expect(diagram).not.toContainText("m = 0.2");
  await panel.getByRole("button",{name:"Reveal next step",exact:true}).click();
  await expect(diagram).toContainText("m = 0.2");
  await expect(panel.locator("video")).toHaveAttribute("src","https://resource2.heygen.ai/videos/adam-test.mp4",{timeout:15000});
  await expect(panel.locator("video")).toHaveAttribute("controls","");
  expect(calls.filter(name => name === "get_lesson_video")).toHaveLength(1);
  expect(calls.filter(name => name === "start_lesson_video")).toHaveLength(1);
});

test("an unavailable video retains full reading and does not submit a generation",async({page}) => {
  const calls = await mockCalls(page,video("unavailable",{message:"HeyGen is not configured."}));
  await page.setViewportSize({width:360,height:800});
  await openAdamRoadmap(page);
  const panel = page.frameLocator("iframe");
  await panel.getByRole("button",{name:"Teach me",exact:true}).first().click();
  await expect(panel.getByText("HeyGen is not configured.",{exact:true})).toBeVisible();
  await expect(panel.getByRole("button",{name:"Generate video lesson",exact:true})).toHaveCount(0);
  await expect(panel.getByRole("heading",{name:"Why do we need two averages?",exact:true})).toBeVisible();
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
    return route.fulfill({json:{jsonrpc:"2.0",id:message.id,result:{isError:true,content:[{type:"text",text:"Sign in to generate a video."}]}}});
  });
  await openAdamRoadmap(page);
  const panel = page.frameLocator("iframe");
  await panel.getByRole("button",{name:"Teach me",exact:true}).first().click();
  await expect(panel.locator(".lesson-video").getByRole("alert")).toHaveText("Sign in to generate a video.");
  await expect(panel.getByRole("region",{name:"Full-paper reading"})).toBeVisible();
  expect(submittedPaper).toBe(lesson(video("idle")).paper.id);
  await expect(panel.locator("footer").getByRole("status")).toHaveText("Connected");
  await expect(panel.getByRole("button",{name:"Refresh workspace",exact:true})).toBeEnabled();
});

test("an expired video can refresh its playback URL without submitting another generation",async({page}) => {
  const calls = await mockCalls(page,video("ready",{url:"https://resource2.heygen.ai/videos/expired-test.mp4",pageUrl:"https://app.heygen.com/videos/adam-test"}));
  await openAdamRoadmap(page);
  const panel = page.frameLocator("iframe");
  await panel.getByRole("button",{name:"Teach me",exact:true}).first().click();
  const player = panel.locator("video");
  await expect(player).toHaveAttribute("src","https://resource2.heygen.ai/videos/expired-test.mp4");
  await player.evaluate(node => node.dispatchEvent(new Event("error")));
  await expect(panel.getByText("The video cannot play in this panel right now. Open the video link below.",{exact:true})).toBeVisible();
  await panel.getByRole("button",{name:"Check video status",exact:true}).click();
  await expect(player).toHaveAttribute("src","https://resource2.heygen.ai/videos/adam-test.mp4");
  await expect(panel.getByRole("link",{name:"Open video ↗",exact:true})).toHaveAttribute("href","https://app.heygen.com/videos/adam-test");
  expect(calls.filter(name => name === "get_lesson_video")).toHaveLength(1);
  expect(calls).not.toContain("start_lesson_video");
});

test("Adam simulation advances from theta 2 to 1.9 and resets when its learning rate changes",async({page}) => {
  const calls = await mockCalls(page,video("unavailable"));
  await openAdamRoadmap(page);
  const panel = page.frameLocator("iframe");
  await panel.getByRole("button",{name:"Teach me",exact:true}).first().click();
  const lab = panel.getByRole("region",{name:"Adam one-dimensional lab",exact:true});
  const theta = lab.getByLabel("Current parameter",{exact:true});
  await expect(theta).toHaveText("2.0000");
  await lab.getByRole("button",{name:"Take one Adam step",exact:true}).click();
  await expect(theta).toHaveText("1.9000");
  await expect(lab.getByRole("img")).toHaveAccessibleName(/step 1, parameter 1.9000/);
  await lab.getByRole("slider",{name:"Illustrative learning rate",exact:true}).focus();
  await page.keyboard.press("End");
  await expect(theta).toHaveText("2.0000");
  await lab.getByRole("button",{name:"Take one Adam step",exact:true}).click();
  await expect(theta).toHaveText("1.5000");
  await lab.getByRole("button",{name:"Reset example",exact:true}).click();
  await expect(theta).toHaveText("2.0000");
  expect(calls).not.toContain("start_lesson_video");
});

test("ready videos are reused, and demo reading never starts or polls jobs",async({page}) => {
  const ready = video("ready",{url:"https://resource2.heygen.ai/videos/adam-test.mp4"});
  const calls = await mockCalls(page,ready);
  await openAdamRoadmap(page);
  const panel = page.frameLocator("iframe");
  await panel.getByRole("button",{name:"Teach me",exact:true}).first().click();
  await expect(panel.locator("video")).toBeVisible();
  expect(calls).not.toContain("start_lesson_video");
  await sendLesson(page,{view:"cards",lesson:lesson(video("queued")),demo:{source:"bundled-fixture",label:"Demo · sample data, not live research"}});
  await expect(panel.getByRole("button",{name:"Check video status",exact:true})).toBeDisabled();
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
  expect(data.lesson.reading.language).toBe("en");
  expect(JSON.stringify(data.lesson)).not.toMatch(/\p{Script=Han}/u);
  const panel = page.frameLocator("iframe");
  await expect(page.locator("#host-status")).toContainText("Adam curated full-paper lesson (real tool)");
  await expect(panel.locator(".lesson-video .video-state")).toContainText(/video is not ready|The video lesson has not been published/i);
  await expect(panel.locator(".lesson-reading")).toHaveAttribute("lang","en");
  await expect(panel.getByRole("navigation",{name:"Reading chapters"}).getByRole("button")).toHaveCount(11);
  await expect(panel.locator(".nav .dot")).toHaveCount(6);
  await expect(panel.locator(".head")).toContainText("Card 1 of 6");
  await expect(panel.getByRole("link",{name:"Diederik P. Kingma · Author homepage",exact:true})).toHaveAttribute("href","https://dpkingma.com/");
  const lab = panel.getByRole("region",{name:"Adam one-dimensional lab",exact:true});
  await lab.getByRole("button",{name:"Take one Adam step",exact:true}).click();
  await expect(lab.getByLabel("Current parameter",{exact:true})).toHaveText("1.9000");
  await panel.getByRole("button",{name:"2. Two memories",exact:true}).click();
  await expect(panel.getByRole("link",{name:"Gabriel Goh · Why Momentum Really Works",exact:true})).toHaveAttribute("href","https://distill.pub/2017/momentum/");
  await expect(panel.locator(".chapter-sources a").first()).toHaveAttribute("href","https://arxiv.org/pdf/1412.6980v9#page=2");
  await panel.getByRole("heading",{name:"What happens when one memory tracks direction and the other tracks scale?",exact:true}).scrollIntoViewIfNeeded();
  await page.screenshot({path:"test-results/adam-reading-desktop.png",fullPage:true});
  await page.setViewportSize({width:360,height:800});
  await lab.getByRole("heading",{name:"Where will Adam move next on this bowl?",exact:true}).scrollIntoViewIfNeeded();
  expect(await page.frames()[1].evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({path:"test-results/adam-reading-mobile.png",fullPage:true});
  await panel.getByRole("button",{name:"Refresh workspace"}).click();
  await expect(panel.getByRole("button",{name:"Refresh workspace"})).toBeEnabled();
  await expect(panel.getByRole("navigation",{name:"Reading chapters"}).getByRole("button")).toHaveCount(11);
  expect(calls.filter(name => name === "get_micro_lesson")).toHaveLength(2);
  expect(calls).toContain("get_micro_lesson");
  expect(calls).not.toContain("start_lesson_video");
  expect(calls).not.toContain("get_lesson_video");
  expect(errors).toEqual([]);
});


test("a text-only host lesson brief preserves the current panel until cards arrive",async({page}) => {
  await page.goto("/?fixture=roadmap");
  const panel = page.frameLocator("iframe");
  await expect(panel.locator("footer").getByRole("status")).toHaveText("Connected");
  const before = await panel.locator(".research-content").textContent();
  await page.locator("iframe").evaluate((node:HTMLIFrameElement) => {
    node.contentWindow!.postMessage({jsonrpc:"2.0",method:"ui/notifications/tool-result",params:{content:[{type:"text",text:"Write cards from this brief, then call show_lesson."}]}},"*");
  });
  await expect(panel.locator("footer").getByRole("status")).toHaveText("Connected");
  await expect(panel.locator(".research-content")).toHaveText(before!);
});
