
export class BookShareResponseDto {
  id!: string;
  createdAt!: Date;

  book!: {
    id: string;
    title: string;
    author: string;
    genre: string;
    description: string | null;
    fileUrl: string;
    coverImageUrl: string | null;
  };

  owner!: {
    id: string;
    username: string;
  };

  recipient!: {
    id: string;
    username: string;
  };
}