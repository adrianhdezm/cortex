CREATE TABLE `thread_queued_messages` (
	`id` text PRIMARY KEY NOT NULL,
	`thread_id` text NOT NULL,
	`position` integer NOT NULL,
	`content` text NOT NULL,
	`command_id` text NOT NULL,
	FOREIGN KEY (`thread_id`) REFERENCES `threads`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `thread_queued_messages_thread_id_position_idx` ON `thread_queued_messages` (`thread_id`,`position`);