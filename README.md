# Ghostty 图标切换工具

本工具用于切换 Ghostty 的 `macos-icon` 配置，并展示 Ghostty 安装包内置图标预览。

## 启动

双击 `start.command`，或者在当前目录运行：

```bash
npm start
```

切换后需要完全退出并重新打开 Ghostty，Dock 和应用切换器图标才会刷新。

## 复制到其他 Mac

整个 `ghostty-icon-switcher` 目录可以直接复制到其他电脑。工具会自动查找 Ghostty：

- 优先使用 `GHOSTTY_APP_PATH` 环境变量
- 然后检查 `/Applications/Ghostty.app`
- 然后检查 `~/Applications/Ghostty.app`
- 最后通过 Spotlight 按 bundle id 查找

如果 Ghostty 安装在特殊位置，可以这样启动：

```bash
GHOSTTY_APP_PATH="/你的路径/Ghostty.app" npm start
```
