CREATE TABLE `companion_settings` (
	`id` integer PRIMARY KEY NOT NULL,
	`is_on` integer NOT NULL
);
--> statement-breakpoint
ALTER TABLE `harness_settings` ADD `companion_model` text;--> statement-breakpoint
ALTER TABLE `threads` ADD `title_source` text DEFAULT 'user' NOT NULL;--> statement-breakpoint
-- A thread that has a title keeps it, also one its first message gave: only one without gets another.
UPDATE `threads` SET `title_source` = 'none' WHERE NOT `has_own_title`;