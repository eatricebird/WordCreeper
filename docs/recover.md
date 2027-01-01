## 备份开发环境
将本项目除`node_modules`以外的全部文件打包成一个zip文件

## 新机器上的恢复开放环境步骤
1. 解压缩zip文件
2. 新机器装 Node.js（LTS 版）+ Git #如果有就不装
3. cd minecraft_word
4. npm install        # 版本由 package-lock.json 锁定，和现在完全一致
5. npm run dev        # 验证跑通

## 为什么不能直接git clone本项目
本项目包含从minecraft java版提取的素材，而且目前项目是公开的项目，放置官方素材有侵权风险。所以官方素材被加入了.gitignore。这样clone出来的项目是不完整的，不能用于开发。