import multer from 'multer';
import path from 'node:path';
import { badRequest } from '../common/errors';

/**
 * File upload validation.
 *
 * Files are buffered in memory (the size limit keeps this bounded) and then
 * handed to the FileStore, which decides where they live (Drive or disk).
 * Both the extension and the declared MIME type must be on the allow-list;
 * this blocks executables and HTML/SVG uploads that could be used for XSS.
 */
export const FILE_POLICIES = {
  documents: {
    extensions: ['.pdf', '.doc', '.docx', '.ppt', '.pptx', '.xls', '.xlsx', '.txt', '.odt', '.odp', '.rtf', '.csv', '.zip', '.png', '.jpg', '.jpeg'],
    mimeTypes: [
      'application/pdf',
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/vnd.ms-powerpoint',
      'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      'application/vnd.ms-excel',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'application/vnd.oasis.opendocument.text',
      'application/vnd.oasis.opendocument.presentation',
      'application/rtf',
      'text/plain',
      'text/csv',
      'application/zip',
      'application/x-zip-compressed',
      'image/png',
      'image/jpeg',
    ],
  },
  images: {
    extensions: ['.png', '.jpg', '.jpeg', '.webp'],
    mimeTypes: ['image/png', 'image/jpeg', 'image/webp'],
  },
} as const;

export type FilePolicy = keyof typeof FILE_POLICIES;

export function isAllowedFile(policy: FilePolicy, fileName: string, mimeType: string): boolean {
  const rules = FILE_POLICIES[policy];
  const extension = path.extname(fileName).toLowerCase();
  return (rules.extensions as readonly string[]).includes(extension) && (rules.mimeTypes as readonly string[]).includes(mimeType);
}

export function createUploader(maxBytes: number, policy: FilePolicy, maxFiles = 5) {
  return multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: maxBytes, files: maxFiles },
    fileFilter: (_req, file, callback) => {
      if (!isAllowedFile(policy, file.originalname, file.mimetype)) {
        callback(badRequest(`File type not allowed: ${file.originalname}`));
        return;
      }
      callback(null, true);
    },
  });
}
