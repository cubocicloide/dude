---
'@cubocicloide/stack-react-fastapi': patch
---

When `dude iac push` or `ship` stops on a tag already in the immutable repository, it now suggests `dude iac ship --tag <tag>.1` to build, push and deploy under another tag. The previous suggestion, `dude iac push --tag <tag>.1`, failed: no image had been built under that tag.
