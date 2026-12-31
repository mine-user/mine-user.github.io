import { z } from '@/vendor/zod/index.mjs';

/* 站点 CSP 不含 'unsafe-eval'，而 zod 默认会用 new Function 把每个校验器编译成 JIT 函数，
 * 首次解析时就会触发一条 securitypolicyviolation（DevTools Issues 里那条「CSP blocks eval」）。
 * 这里在定义 schema 之前关掉 JIT：校验器改为解释执行，行为完全一致，本站只有 4 个字段，
 * 性能差异可以忽略。 */
z.config({ jitless: true });

export const contactSchema = z.object({
  name: z.string().trim().min(1, '请填写姓名').max(50, '姓名过长'),
  email: z
    .string()
    .trim()
    .min(1, '请填写邮箱')
    .max(255, '邮箱过长')
    .email('请输入正确的邮箱地址'),
  content: z.string().trim().min(1, '请填写内容').max(2000, '内容过长'),
  // 蜜罐：真实访客不会填写，仅用于拦截机器人
  website: z.string().trim().max(0, '检测到异常提交'),
});

export type ContactInput = z.infer<typeof contactSchema>;
