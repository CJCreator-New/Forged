import path from "node:path";

const DIRECTIVE = /^\s*(?:eslint-(?:disable|enable)|@ts-expect-error\s+\S|global\s|<reference\s|@vitest-environment\s)/;

export const isDirective = (comment) => DIRECTIVE.test(comment.value.replace(/^\*/, ""));

const noComments = {
  meta: {
    type: "suggestion",
    docs: { description: "Ban code comments. Record decisions in docs/adr and file issues for hacks instead." },
    schema: [{ type: "object", properties: { baseline: { type: "object", additionalProperties: { type: "integer" } } }, additionalProperties: false }],
    messages: {
      overBaseline:
        "Comments are banned ({{count}} in this file, baseline allows {{allowed}}). Put the why in docs/adr or an issue, and see the delete-comment skill.",
    },
  },
  create(context) {
    const baseline = context.options[0]?.baseline ?? {};
    const key = path.relative(context.cwd, context.filename).split(path.sep).join("/");
    return {
      Program() {
        const comments = context.sourceCode.getAllComments().filter((c) => !isDirective(c));
        const allowed = baseline[key] ?? 0;
        if (comments.length <= allowed) return;
        for (const comment of comments) {
          context.report({ loc: comment.loc, messageId: "overBaseline", data: { count: comments.length, allowed } });
        }
      },
    };
  },
};

const plugin = { meta: { name: "postline-local" }, rules: { "no-comments": noComments } };

export default plugin;
