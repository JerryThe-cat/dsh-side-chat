# DSH 一键侧聊 · Side chat

在 DeepSeek Harness Web 的会话标题栏点 **侧聊**，以当前对话已经提交的记录为起点，在右侧开启独立分支。无需先给主代理发送消息，也不需要等待它回复。

## 安装

1. 使用 DSH Web `0.2.2-rc.5`（当前声明的兼容版本）。
2. 在本仓库的 **Releases → v1.0.0 → Assets** 中复制 `local-dsh-side-chat-1.0.0.tgz` 的下载链接。不要选 GitHub 自动生成的 Source code 压缩包。
3. 打开 DSH **插件 → 添加插件**，粘贴下载链接，安装并启用。刷新页面，然后打开一个已有对话。

## 使用

- 点击标题栏的 **侧聊**。后续追问在分支里，不会写回主对话。
- 收起侧栏再点按钮，会回到同一侧聊。关闭侧聊标签后再点，会从主会话的最新位置创建新分支。
- 未提交的草稿和流式输出不包含在分支中。隔离的是对话历史，不是文件：主会话和分支使用同一个工作区。

## 开发

```sh
npm run build
npm test
npm pack
```

The header button opens an independent fork in the right sidebar. Install the `.tgz` release asset through **Plugins → Add plugin** in DSH Web `0.2.2-rc.5`.
