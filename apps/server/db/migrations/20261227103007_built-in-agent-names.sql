-- Claude and Codex as they are become Claude Agent and Codex Agent, also in the threads that are with them. No two agents share a name, so one that somebody gave such a name makes way.
UPDATE `agents` SET `name` = `name` || ' ' || substr(`id`, 1, 8) WHERE NOT `is_built_in` AND lower(`name`) IN ('claude agent', 'codex agent');--> statement-breakpoint
UPDATE `agents` SET `name` = 'Claude Agent' WHERE `id` = 'c1a0de00-0000-4000-8000-000000000001';--> statement-breakpoint
UPDATE `agents` SET `name` = 'Codex Agent' WHERE `id` = 'c0de0000-0000-4000-8000-000000000002';--> statement-breakpoint
UPDATE `threads` SET `agent_name` = 'Claude Agent' WHERE `agent_id` = 'c1a0de00-0000-4000-8000-000000000001';--> statement-breakpoint
UPDATE `threads` SET `agent_name` = 'Codex Agent' WHERE `agent_id` = 'c0de0000-0000-4000-8000-000000000002';
