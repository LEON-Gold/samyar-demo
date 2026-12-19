self.__MIDDLEWARE_MATCHERS = [
  {
    "regexp": "^\\/samyar-demo(?:\\/(_next\\/data\\/[^/]{1,}))?(?:\\/((?!api|_next|login|design|fonts|favicon|icon|logo|brand-mark|manifest).*))(\\.json|\\.rsc|\\.segments\\/.+\\.segment\\.rsc)?[\\/#\\?]?$",
    "originalSource": "/((?!api|_next|login|design|fonts|favicon|icon|logo|brand-mark|manifest).*)"
  }
];self.__MIDDLEWARE_MATCHERS_CB && self.__MIDDLEWARE_MATCHERS_CB()