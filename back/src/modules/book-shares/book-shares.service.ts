import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, QueryFailedError } from 'typeorm';

import { BookShare } from './entities/book-share.entity';
import { Book } from '../books/entities/books.entity';
import { User } from '../users/entities/users.entity';
import { CreateBookShareDto } from './dto/create-book-share.dto';
import { BookShareResponseDto } from './dto/book-share-response.dto';

interface PostgresError {
  code: string;
}

@Injectable()
export class BookSharesService {
  constructor(
    @InjectRepository(BookShare)
    private readonly bookShareRepository: Repository<BookShare>,

    @InjectRepository(Book)
    private readonly bookRepository: Repository<Book>,

    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
  ) {}


//*Create services

  async create(
    createBookShareDto: CreateBookShareDto,
    ownerId: string,
  ): Promise<BookShare> {
    const { bookId, recipientId } = createBookShareDto;

    const book = await this.bookRepository.findOne({
      where: { id: bookId },
      relations: { owner: true },
    });

    if (!book) {
      throw new NotFoundException(`Book with id ${bookId} not found`);
    }

    if (book.owner.id !== ownerId) {
      throw new ForbiddenException('You are not the owner of this book');
    }

    if (recipientId === ownerId) {
      throw new BadRequestException('You cannot share a book with yourself');
    }

    const recipient = await this.userRepository.findOne({
      where: { id: recipientId },
    });

    if (!recipient) {
      throw new NotFoundException(`User with id ${recipientId} not found`);
    }

    const bookShare = this.bookShareRepository.create({
      book,
      recipient,
    });

    try {
      return await this.bookShareRepository.save(bookShare);
    } catch (error) {
      if (error instanceof QueryFailedError) {
        const driverError = error.driverError as PostgresError;

        if (driverError.code === '23505') {
          throw new ConflictException('This book is already shared with this user');
        }
      }

      throw error;
    }
  }

//* Read services

  async findSent(ownerId: string): Promise<BookShareResponseDto[]> {
    const shares = await this.bookShareRepository.find({
      where: {
        book: {
          owner: {
            id: ownerId,
          },
        },
      },
      relations: {
        book: {
          owner: true,
        },
        recipient: true,
      },
      order: {
        createdAt: 'DESC',
      },
    });

    return shares.map((share) => this.toResponseDto(share));
  }

  async findReceived(recipientId: string): Promise<BookShareResponseDto[]> {
    const shares = await this.bookShareRepository.find({
      where: {
        recipient: {
          id: recipientId,
        },
      },
      relations: {
        book: {
          owner: true,
        },
        recipient: true,
      },
      order: {
        createdAt: 'DESC',
      },
    });

    return shares.map((share) => this.toResponseDto(share));
  }

  //* Response mapper

  private toResponseDto(share: BookShare): BookShareResponseDto {
    return {
      id: share.id,
      createdAt: share.createdAt,

      book: {
        id: share.book.id,
        title: share.book.title,
        author: share.book.author,
        genre: share.book.genre,
        description: share.book.description,
        fileUrl: share.book.fileUrl,
        coverImageUrl: share.book.coverImageUrl,
      },

      owner: {
        id: share.book.owner.id,
        username: share.book.owner.username,
      },

      recipient: {
        id: share.recipient.id,
        username: share.recipient.username,
      },
    };
  }

  //* Delete services
  async remove(id: string, ownerId: string): Promise<{ message: string }> {
    const share = await this.bookShareRepository.findOne({
      where: { id },
      relations: {
        book: {
          owner: true,
        },
      },
    });

    if (!share) {
      throw new NotFoundException(`Book share with id ${id} not found`);
    }

    if (share.book.owner.id !== ownerId) {
      throw new ForbiddenException(
        'You are not allowed to revoke this book share',
      );
    }

    await this.bookShareRepository.remove(share);

    return {
      message: 'Book share revoked successfully',
    };
  }
}