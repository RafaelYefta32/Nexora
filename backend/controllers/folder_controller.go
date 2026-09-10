package controllers

import (
	// "time"
	"example.com/pkm-app/config"
	"example.com/pkm-app/models"
	"net/http"
	"github.com/gin-gonic/gin"
	// "gorm.io/gorm"
	"github.com/google/uuid"
)

// get all folders for "Folders" page for authenticated user (for testing only)
func GetFolders(c *gin.Context){
	var folders []models.Folder

	userID := c.Query("user_id")

    if userID == "" {
        c.JSON(http.StatusBadRequest, gin.H{
            "error": "user_id wajib diisi",
        })
        return
    }

	if err := config.DB.Find(&folders, "user_id = ?", userID).Error; err != nil{
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	
	c.JSON(http.StatusOK, gin.H{"folders": folders})
}

func getFolderNotes(folderID uuid.UUID, notes *[]models.Note) error {
    // Ambil note dari folder saat ini
    var folderNotes []models.Note

    if err := config.DB.
        Where("folder_id = ?", folderID).
        Find(&folderNotes).Error; err != nil {
        return err
    }

    *notes = append(*notes, folderNotes...)

    // Ambil child folder
    var children []models.Folder

    if err := config.DB.
        Where("parent_id = ?", folderID).
        Find(&children).Error; err != nil {
        return err
    }

    // Recursive ke setiap child
    for _, child := range children {
        if err := getFolderNotes(child.ID, notes); err != nil {
            return err
        }
    }

    return nil
}

// get data for specified folder chosen
func GetFolderbyId(c *gin.Context){
	var folder models.Folder
	paramsId := c.Param("id")

	if folderData := config.DB.First(&folder, "id = ?", paramsId).Error; folderData != nil {
		c.JSON(http.StatusNotFound, gin.H{
			"error": "Folder tidak ditemukan",
		})
		return
	}

	var notes []models.Note

    if err := getFolderNotes(folder.ID, &notes); err != nil {
        c.JSON(http.StatusInternalServerError, gin.H{
            "error": err.Error(),
        })
        return
    }

	c.JSON(http.StatusOK, gin.H{
		"notes": notes,
	})
}

// create new folder 
func CreateFolder(c *gin.Context){
	var folder models.Folder

	if err := c.ShouldBindJSON(&folder); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	if err := config.DB.Create(&folder).Error; err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusCreated, gin.H{
		"message": "Folder berhasil dibuat",
		"folder":    folder,
	})
}

// update specified folder data
func UpdateFolder(c *gin.Context){
	var folder models.Folder
	paramsId := c.Param("id")

	if folderData := config.DB.First(&folder, "id = ?", paramsId).Error; folderData != nil {
		c.JSON(http.StatusNotFound, gin.H{
			"error": "Folder tidak ditemukan",
		})
		return
	}

	var input models.Folder
	if err := c.ShouldBindJSON(&input); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	config.DB.Model(&folder).Updates(&input)
	c.JSON(http.StatusOK, gin.H{
		"message": "Folder berhasil diupdate",
		"folder": folder,
	})
}

func deleteChildFolders(folderID string) error {
	// Cari semua child folder
	var children []models.Folder

	if err := config.DB.
		Where("parent_id = ?", folderID).
		Find(&children).Error; err != nil {
		return err
	}

	for _, child := range children {

		if err := config.DB.
			Model(&models.Note{}).
			Where("folder_id = ?", child.ID).
			Update("folder_id", nil).Error; err != nil {
			return err
		}

		if err := deleteChildFolders(child.ID); err != nil {
			return err
		}

		// Hapus child folder
		if err := config.DB.
			Unscoped().
			Delete(&child).Error; err != nil {
			return err
		}
	}

	return nil
}

func DeleteFolder(c *gin.Context){
	var folder models.Folder
	paramsId := c.Param("id")

	if err := config.DB.First(&folder, "id = ?", paramsId).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{
			"error": "Folder tidak ditemukan",
		})
		return
	}

	if err := deleteChildFolders(paramsId); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{
			"error": err.Error(),
		})
		return
	}	

	var notes []models.Note
	config.DB.Model(&notes).Where("folder_id = ?",paramsId).Update("folder_id", nil)

	if folderData := config.DB.First(&folder, "id = ?", paramsId).Error; folderData != nil {
		c.JSON(http.StatusNotFound, gin.H{
			"error": "Folder tidak ditemukan",
		})
		return
	}

	config.DB.Unscoped().Delete(&folder)
	c.JSON(http.StatusOK, gin.H{
		"message": "Folder berhasil dihapus",
	})
}

