这个站没有任何构建步骤。没有 Node、没有 npm、没有 `dist` 目录。改完文件推上去，一两分钟后线上就是新的。

原因很简单：我评估一个工具的标准是「半年后我还愿不愿意打开它」。一个需要先 `npm install` 才能写文章的环境，我大概率会放弃。

## 目录长这样

```text
.
├── index.html          首页（介绍 + 精选项目 + 最近文章）
├── projects.html       项目列表
├── knowledge.html      知识库（技能栈 + 知识条目检索）
├── blog.html           文章列表（标签筛选）
├── post.html           文章模板（读 ?p=slug 渲染）
├── links.html          导航页
├── 404.html            自定义 404
├── assets/
│   ├── style.css       全部样式
│   └── app.js          列表加载 + Markdown 渲染 + 主题切换
├── data/
│   ├── projects.json   项目数据
│   └── knowledge.json  技能栈与知识条目
└── posts/
    ├── posts.json      文章索引
    └── hello-world.md  正文
```

## 发一篇新文章的完整流程

**方式一：可视化编辑台（推荐）**

双击项目根目录的 `编辑内容.bat`，浏览器会打开 `admin.html`：

1. 点「选择站点文件夹」，授权一次（之后会记住）。
2. 在「文章」标签页点「写新文章」，填标题、日期、标签，正文用 Markdown 写。
3. 点「保存到文件」——它直接写入 `posts/` 和 `posts.json`。
4. 双击 `publish.bat`，输入一句更新说明，回车，自动提交推送。

项目和技能栈、知识卡片、导航链接也都在编辑台里改，同样是表单操作。

**方式二：手动改文件**

1. 在 `posts/` 下新建 `my-post.md`，用 Markdown 写正文。
2. 打开 `posts/posts.json`，在数组最前面加一段：

```json
{
  "slug": "my-post",
  "title": "文章标题",
  "date": "2026-12-12",
  "tags": ["标签"]
}
```

3. 提交并推送。

```bash
git add .
git commit -m "post: 文章标题"
git push
```

就这样。`slug` 必须和文件名（去掉 `.md`）完全一致，因为它决定了文章地址 `post.html?p=my-post`。

## 为什么用「索引文件」而不是自动扫描

静态托管没有目录列表接口，浏览器拿不到「这个文件夹里有什么」。所以必须有一份显式的索引。

另一种做法是把每篇文章写成独立 HTML 页面，省掉 `posts.json`——但那样每次写作都要复制一堆 `<div class="prose">` 标签，而且改样式要改所有文件。用 Markdown 换一份索引文件，我认为是划算的。

## 两个必须知道的坑

**本地直接双击打开会白屏。** 因为 `fetch()` 在 `file://` 协议下会被浏览器拦截。本地预览要先起个服务器：

```bash
python -m http.server 8000
```

然后访问 `http://localhost:8000`。部署到 GitHub Pages 之后就没有这个问题了，那边是正常的 HTTP 服务。

**路径一律用相对路径。** 如果你的仓库名不是 `用户名.github.io`（也就是项目站），站点会挂在 `https://用户名.github.io/仓库名/` 下面。这时候任何以 `/` 开头的绝对路径都会指错地方。这份模板里所有链接都是相对的，改的时候保持一致就行。

## 关于主题切换

顶栏那个按钮会在浅色和深色之间切换，选择存在 `localStorage` 里。如果用户从没点过，就跟随系统设置——靠的是 CSS 里的 `prefers-color-scheme` 媒体查询。

`<head>` 里有一小段内联脚本，作用是在页面渲染前就把 `data-theme` 打上，避免刷新时闪一下白屏。这段不能挪到 `app.js` 里，因为外部脚本加载得比首屏渲染晚。

## 一点取舍

| 需求 | 这份模板 | 替代方案 |
| --- | --- | --- |
| 写文章 | Markdown + 改 JSON | Hexo / Hugo（要构建） |
| 搜索 | 无 | 加一个前端全文搜索库 |
| 评论 | 无 | giscus（基于 GitHub Discussions） |
| 图床 | 直接放 `assets/img/` | 对象存储 + CDN |

我暂时不需要后两行。等真的需要了再加，反正静态站加东西的成本很低。
